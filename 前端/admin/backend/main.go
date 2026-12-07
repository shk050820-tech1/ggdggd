package main

import (
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"net/http"
	"os"
	"sort"
	"strings"
	"sync"
	"time"

	tiana "github.com/tianacloud/sdk-go"
	"github.com/tianacloud/sdk-go/function"
	tianasqlite "github.com/tianacloud/sdk-go-sqlite"
)

// ---------- database ----------

var (
	dbOnce sync.Once
	dbPool *sql.DB
	dbErr  error
)

func getDB() (*sql.DB, error) {
	dbOnce.Do(func() {
		params, err := function.ReadConfig()
		if err != nil {
			dbErr = err
			return
		}
		endpoint, e1 := params.Get("SQLITE_ENDPOINT")
		secret, e2 := params.Get("SQLITE_TOKEN")
		if e1 != nil || e2 != nil || endpoint == "" || secret == "" {
			dbErr = errors.New("database params not configured")
			return
		}
		token, err := tiana.NewToken(secret)
		if err != nil {
			dbErr = err
			return
		}
		connector, err := tianasqlite.NewConnector(tianasqlite.Config{
			Gateway:        tiana.Config{Endpoint: endpoint, Token: token},
			RequestTimeout: 30 * time.Second,
		})
		if err != nil {
			dbErr = err
			return
		}
		dbPool = sql.OpenDB(connector)
		dbPool.SetMaxOpenConns(4)
		dbPool.SetMaxIdleConns(4)
	})
	return dbPool, dbErr
}

// ---------- small helpers ----------

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}

func writeErr(w http.ResponseWriter, status int, msg string) {
	writeJSON(w, status, map[string]string{"error": msg})
}

func decodeJSON(r *http.Request, v any) error {
	defer r.Body.Close()
	return json.NewDecoder(io.LimitReader(r.Body, 2<<20)).Decode(v)
}

func newID() string {
	b := make([]byte, 9)
	_, _ = rand.Read(b)
	return hex.EncodeToString(b)
}

func newToken() string {
	b := make([]byte, 32)
	_, _ = rand.Read(b)
	return hex.EncodeToString(b)
}

func hashToken(t string) string {
	h := sha256.Sum256([]byte(t))
	return hex.EncodeToString(h[:])
}

// ---------- password hashing (PBKDF2-HMAC-SHA256, stdlib only) ----------

const pbkdf2Iter = 100000

func pbkdf2Key(password, salt []byte, iter, keyLen int) []byte {
	hashLen := sha256.Size
	numBlocks := (keyLen + hashLen - 1) / hashLen
	var out []byte
	for block := 1; block <= numBlocks; block++ {
		mac := hmac.New(sha256.New, password)
		mac.Write(salt)
		mac.Write([]byte{byte(block >> 24), byte(block >> 16), byte(block >> 8), byte(block)})
		u := mac.Sum(nil)
		t := make([]byte, len(u))
		copy(t, u)
		for i := 1; i < iter; i++ {
			mac = hmac.New(sha256.New, password)
			mac.Write(u)
			u = mac.Sum(nil)
			for j := range t {
				t[j] ^= u[j]
			}
		}
		out = append(out, t...)
	}
	return out[:keyLen]
}

func hashPassword(pw string) string {
	salt := make([]byte, 16)
	_, _ = rand.Read(salt)
	key := pbkdf2Key([]byte(pw), salt, pbkdf2Iter, 32)
	return fmt.Sprintf("pbkdf2$%d$%s$%s", pbkdf2Iter, hex.EncodeToString(salt), hex.EncodeToString(key))
}

func verifyPassword(pw, stored string) bool {
	parts := strings.Split(stored, "$")
	if len(parts) != 4 || parts[0] != "pbkdf2" {
		return false
	}
	iter := pbkdf2Iter
	_, _ = fmt.Sscanf(parts[1], "%d", &iter)
	salt, err1 := hex.DecodeString(parts[2])
	expect, err2 := hex.DecodeString(parts[3])
	if err1 != nil || err2 != nil || len(salt) == 0 || len(expect) == 0 {
		return false
	}
	got := pbkdf2Key([]byte(pw), salt, iter, len(expect))
	return subtle.ConstantTimeCompare(got, expect) == 1
}

// ---------- i18n / json array helpers ----------

func i18nToJSON(m map[string]string) string {
	if m == nil {
		return "{}"
	}
	b, _ := json.Marshal(m)
	return string(b)
}

func jsonToI18n(s string) map[string]string {
	m := map[string]string{}
	if s != "" {
		_ = json.Unmarshal([]byte(s), &m)
	}
	if m == nil {
		m = map[string]string{}
	}
	return m
}

func arrToJSON(v []string) string {
	if v == nil {
		v = []string{}
	}
	b, _ := json.Marshal(v)
	return string(b)
}

func jsonToArr(s string) []string {
	a := []string{}
	if s != "" {
		_ = json.Unmarshal([]byte(s), &a)
	}
	if a == nil {
		a = []string{}
	}
	return a
}

// ---------- request identity ----------

// getToken returns the app-level session token from header or query.
func getToken(r *http.Request) string {
	if t := strings.TrimSpace(r.Header.Get("X-Auth-Token")); t != "" {
		return t
	}
	if a := strings.TrimSpace(r.Header.Get("Authorization")); strings.HasPrefix(a, "Bearer ") {
		return strings.TrimSpace(strings.TrimPrefix(a, "Bearer "))
	}
	return strings.TrimSpace(r.URL.Query().Get("token"))
}

func authUser(r *http.Request, db *sql.DB) (string, bool) {
	t := getToken(r)
	if t == "" {
		return "", false
	}
	var userID string
	err := db.QueryRowContext(r.Context(),
		"SELECT user_id FROM sessions WHERE token_hash=? AND expires_at > datetime('now')",
		hashToken(t)).Scan(&userID)
	if err != nil {
		return "", false
	}
	return userID, true
}

func isAdmin(r *http.Request) bool {
	caller, present := function.CallerFromRequest(r)
	if present && caller.IsAppOwner() {
		return true
	}
	db, err := getDB()
	if err != nil {
		return false
	}
	uid, ok := authUser(r, db)
	if !ok {
		return false
	}
	var role string
	if err := db.QueryRow("SELECT role FROM users WHERE id=?", uid).Scan(&role); err != nil {
		return false
	}
	return role == "admin"
}

// ---------- data structs ----------

type Product struct {
	ID           string            `json:"id"`
	CategoryID   string            `json:"category_id"`
	Title        string            `json:"title"`
	TitleI18n    map[string]string `json:"title_i18n"`
	Summary      string            `json:"summary"`
	SummaryI18n  map[string]string `json:"summary_i18n"`
	Description  string            `json:"description"`
	DescriptionI18n map[string]string `json:"description_i18n"`
	PriceCents   int64             `json:"price_cents"`
	Currency     string            `json:"currency"`
	Unit         string            `json:"unit"`
	Stock        int64             `json:"stock"`
	Images       []string          `json:"images"`
	Purity       string            `json:"purity"`
	Cas          string            `json:"cas"`
	Active       int               `json:"active"`
	Featured     int               `json:"featured"`
	Sort         int               `json:"sort"`
	CategoryName string            `json:"category_name,omitempty"`
	CreatedAt    string            `json:"created_at"`
	UpdatedAt    string            `json:"updated_at"`
}

type Category struct {
	ID         string            `json:"id"`
	Name       string            `json:"name"`
	NameI18n   map[string]string `json:"name_i18n"`
	Slug       string            `json:"slug"`
	Sort       int               `json:"sort"`
	Active     int               `json:"active"`
	ProductCnt int               `json:"product_count,omitempty"`
}

type Activity struct {
	ID        string            `json:"id"`
	Title     string            `json:"title"`
	TitleI18n map[string]string `json:"title_i18n"`
	Subtitle  string            `json:"subtitle"`
	SubtitleI18n map[string]string `json:"subtitle_i18n"`
	Image     string            `json:"image"`
	Link      string            `json:"link"`
	Sort      int               `json:"sort"`
	Active    int               `json:"active"`
	CreatedAt string            `json:"created_at"`
}

type CSChannel struct {
	ID      string `json:"id"`
	Kind    string `json:"kind"`
	Name    string `json:"name"`
	Value   string `json:"value"`
	Enabled int    `json:"enabled"`
	Sort    int    `json:"sort"`
}

type PaymentChannel struct {
	ID       string          `json:"id"`
	Provider string          `json:"provider"`
	Name     string          `json:"name"`
	Enabled  int             `json:"enabled"`
	Config   json.RawMessage `json:"config"`
	Sort     int             `json:"sort"`
}

type Order struct {
	ID              string          `json:"id"`
	UserID          string          `json:"user_id"`
	Status          string          `json:"status"`
	Items           json.RawMessage `json:"items"`
	TotalCents      int64           `json:"total_cents"`
	Currency        string          `json:"currency"`
	CustomerName    string          `json:"customer_name"`
	CustomerEmail   string          `json:"customer_email"`
	CustomerPhone   string          `json:"customer_phone"`
	ShippingAddress string          `json:"shipping_address"`
	Note            string          `json:"note"`
	PaymentProvider string          `json:"payment_provider"`
	PaymentRef      string          `json:"payment_ref"`
	TrackingNo      string          `json:"tracking_no"`
	ShippedAt       string          `json:"shipped_at"`
	CreatedAt       string          `json:"created_at"`
	UpdatedAt       string          `json:"updated_at"`
}

type Quote struct {
	ID           string `json:"id"`
	UserID       string `json:"user_id"`
	ProductID    string `json:"product_id"`
	ProductTitle string `json:"product_title"`
	Quantity     string `json:"quantity"`
	Name         string `json:"name"`
	Email        string `json:"email"`
	Phone        string `json:"phone"`
	Message      string `json:"message"`
	Status       string `json:"status"`
	CreatedAt    string `json:"created_at"`
}

type ChatMessage struct {
	ID        string `json:"id"`
	UserID    string `json:"user_id"`
	Sender    string `json:"sender"`
	Content   string `json:"content"`
	Read      int    `json:"read"`
	CreatedAt string `json:"created_at"`
}

type Domain struct {
	ID        string `json:"id"`
	Domain    string `json:"domain"`
	IsPrimary int    `json:"is_primary"`
	Status    string `json:"status"`
	CreatedAt string `json:"created_at"`
}

type HomeSection struct {
	ID        string `json:"id"`
	Key       string `json:"key"`
	Title     string `json:"title"`
	Subtitle  string `json:"subtitle"`
	Content   string `json:"content"`
	Image     string `json:"image"`
	Link      string `json:"link"`
	Sort      int    `json:"sort"`
	Enabled   int    `json:"enabled"`
	CreatedAt string `json:"created_at"`
}

// ---------- storefront handlers ----------

func handleHealth(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, 200, map[string]string{"status": "ok"})
}

func settingsMap(db *sql.DB) (map[string]string, error) {
	rows, err := db.Query("SELECT key, value FROM settings")
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	m := map[string]string{}
	for rows.Next() {
		var k, v string
		if err := rows.Scan(&k, &v); err != nil {
			return nil, err
		}
		m[k] = v
	}
	return m, rows.Err()
}

func publicSettings(db *sql.DB) (map[string]string, error) {
	all, err := settingsMap(db)
	if err != nil {
		return nil, err
	}
	keys := []string{"store_name", "store_name_zh", "store_tagline_en", "store_tagline_zh", "support_email",
		"default_currency", "languages", "google_client_id", "contact_whatsapp", "contact_telegram",
		"footer_about_en", "footer_about_zh", "theme_color", "logo_url", "custom_domain"}
	out := map[string]string{}
	for _, k := range keys {
		out[k] = all[k]
	}
	out["store_name"] = firstNonEmpty(all["store_name"], "PeptaShop")
	out["default_currency"] = firstNonEmpty(all["default_currency"], "USD")
	return out, nil
}

func firstNonEmpty(vals ...string) string {
	for _, v := range vals {
		if v != "" {
			return v
		}
	}
	return ""
}

func handleStore(w http.ResponseWriter, r *http.Request) {
	db, err := getDB()
	if err != nil {
		writeErr(w, 500, "database unavailable")
		return
	}
	settings, err := publicSettings(db)
	if err != nil {
		writeErr(w, 500, "failed to read settings")
		return
	}
	categories, _ := listCategories(db, true)
	featured, _ := listProducts(db, "", "", "", 1, 8, true, true)
	activities, _ := listActivities(db, true)
	sections, _ := listHomeSections(db, true)
	cs, _ := listCS(db, true)
	payments, _ := listPaymentProviders(db, true)
	var pcount, ccount int
	_ = db.QueryRowContext(r.Context(), "SELECT COUNT(*) FROM products WHERE active=1").Scan(&pcount)
	_ = db.QueryRowContext(r.Context(), "SELECT COUNT(*) FROM categories WHERE active=1").Scan(&ccount)

	writeJSON(w, 200, map[string]any{
		"settings":   settings,
		"categories": categories,
		"featured":   featured,
		"activities": activities,
		"sections":   sections,
		"cs":         cs,
		"payments":   payments,
		"stats":      map[string]int{"products": pcount, "categories": ccount},
	})
}

func handleCategories(w http.ResponseWriter, r *http.Request) {
	db, err := getDB()
	if err != nil {
		writeErr(w, 500, "database unavailable")
		return
	}
	cats, err := listCategories(db, true)
	if err != nil {
		writeErr(w, 500, "failed to list categories")
		return
	}
	writeJSON(w, 200, cats)
}

func handleProducts(w http.ResponseWriter, r *http.Request) {
	db, err := getDB()
	if err != nil {
		writeErr(w, 500, "database unavailable")
		return
	}
	q := r.URL.Query()
	products, err := listProducts(db, q.Get("category"), q.Get("q"), q.Get("sort"), 1, 200, true, false)
	if err != nil {
		writeErr(w, 500, "failed to list products")
		return
	}
	writeJSON(w, 200, products)
}

func handleProductDetail(w http.ResponseWriter, r *http.Request) {
	db, err := getDB()
	if err != nil {
		writeErr(w, 500, "database unavailable")
		return
	}
	id := r.PathValue("id")
	p, err := getProduct(db, id)
	if err != nil {
		writeErr(w, 404, "product not found")
		return
	}
	if p.Active != 1 {
		writeErr(w, 404, "product not found")
		return
	}
	writeJSON(w, 200, p)
}

func handleActivities(w http.ResponseWriter, r *http.Request) {
	db, err := getDB()
	if err != nil {
		writeErr(w, 500, "database unavailable")
		return
	}
	acts, err := listActivities(db, true)
	if err != nil {
		writeErr(w, 500, "failed to list activities")
		return
	}
	writeJSON(w, 200, acts)
}

func handleCSChannels(w http.ResponseWriter, r *http.Request) {
	db, err := getDB()
	if err != nil {
		writeErr(w, 500, "database unavailable")
		return
	}
	cs, err := listCS(db, true)
	if err != nil {
		writeErr(w, 500, "failed to list cs")
		return
	}
	writeJSON(w, 200, cs)
}

// ---------- list helpers ----------

func listCategories(db *sql.DB, activeOnly bool) ([]Category, error) {
	q := "SELECT c.id, c.name, c.name_i18n, c.slug, c.sort, c.active, (SELECT COUNT(*) FROM products p WHERE p.category_id=c.id AND p.active=1) FROM categories c"
	if activeOnly {
		q += " WHERE c.active=1"
	}
	q += " ORDER BY c.sort ASC, c.name ASC"
	rows, err := db.Query(q)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []Category
	for rows.Next() {
		var c Category
		var ni string
		if err := rows.Scan(&c.ID, &c.Name, &ni, &c.Slug, &c.Sort, &c.Active, &c.ProductCnt); err != nil {
			return nil, err
		}
		c.NameI18n = jsonToI18n(ni)
		out = append(out, c)
	}
	if out == nil {
		out = []Category{}
	}
	return out, rows.Err()
}

func listProducts(db *sql.DB, category, q, sortBy string, page, limit int, activeOnly, featuredOnly bool) ([]Product, error) {
	where := []string{}
	args := []any{}
	if activeOnly {
		where = append(where, "p.active=1")
	}
	if featuredOnly {
		where = append(where, "p.featured=1")
	}
	if category != "" {
		where = append(where, "c.slug=?")
		args = append(args, category)
	}
	if q != "" {
		where = append(where, "(p.title LIKE ? OR p.summary LIKE ?)")
		like := "%" + q + "%"
		args = append(args, like, like)
	}
	w := ""
	if len(where) > 0 {
		w = "WHERE " + strings.Join(where, " AND ")
	}
	order := "p.sort ASC, p.title ASC"
	switch sortBy {
	case "price_asc":
		order = "p.price_cents ASC"
	case "price_desc":
		order = "p.price_cents DESC"
	case "newest":
		order = "p.created_at DESC"
	}
	sqlStr := "SELECT " + productCols + " FROM products p LEFT JOIN categories c ON c.id=p.category_id " + w + " ORDER BY " + order + " LIMIT ? OFFSET ?"
	args = append(args, limit, (page-1)*limit)
	rows, err := db.Query(sqlStr, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []Product
	for rows.Next() {
		p, err := scanProduct(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, p)
	}
	if out == nil {
		out = []Product{}
	}
	return out, rows.Err()
}

const productCols = `p.id, p.category_id, p.title, p.title_i18n, p.summary, p.summary_i18n,
p.description, p.description_i18n, p.price_cents, p.currency, p.unit, p.stock, p.images,
p.purity, p.cas, p.active, p.featured, p.sort, p.created_at, p.updated_at, COALESCE(c.name,'')`

type scanner interface{ Scan(...any) error }

func scanProduct(sc scanner) (Product, error) {
	var p Product
	var ti, si, di, im string
	err := sc.Scan(&p.ID, &p.CategoryID, &p.Title, &ti, &p.Summary, &si, &p.Description, &di,
		&p.PriceCents, &p.Currency, &p.Unit, &p.Stock, &im, &p.Purity, &p.Cas, &p.Active,
		&p.Featured, &p.Sort, &p.CreatedAt, &p.UpdatedAt, &p.CategoryName)
	p.TitleI18n = jsonToI18n(ti)
	p.SummaryI18n = jsonToI18n(si)
	p.DescriptionI18n = jsonToI18n(di)
	p.Images = jsonToArr(im)
	return p, err
}

func getProduct(db *sql.DB, id string) (Product, error) {
	row := db.QueryRow("SELECT "+productCols+" FROM products p LEFT JOIN categories c ON c.id=p.category_id WHERE p.id=?", id)
	return scanProduct(row)
}

func listActivities(db *sql.DB, activeOnly bool) ([]Activity, error) {
	q := "SELECT id, title, title_i18n, subtitle, subtitle_i18n, image, link, sort, active, created_at FROM activities"
	if activeOnly {
		q += " WHERE active=1"
	}
	q += " ORDER BY sort ASC, created_at DESC"
	rows, err := db.Query(q)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []Activity
	for rows.Next() {
		var a Activity
		var ti, si string
		if err := rows.Scan(&a.ID, &a.Title, &ti, &a.Subtitle, &si, &a.Image, &a.Link, &a.Sort, &a.Active, &a.CreatedAt); err != nil {
			return nil, err
		}
		a.TitleI18n = jsonToI18n(ti)
		a.SubtitleI18n = jsonToI18n(si)
		out = append(out, a)
	}
	if out == nil {
		out = []Activity{}
	}
	return out, rows.Err()
}

func listHomeSections(db *sql.DB, enabledOnly bool) ([]HomeSection, error) {
	q := "SELECT id, key, title, subtitle, content, image, link, sort, enabled, created_at FROM home_sections"
	if enabledOnly {
		q += " WHERE enabled=1"
	}
	q += " ORDER BY sort ASC, created_at ASC"
	rows, err := db.Query(q)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []HomeSection
	for rows.Next() {
		var s HomeSection
		if err := rows.Scan(&s.ID, &s.Key, &s.Title, &s.Subtitle, &s.Content, &s.Image, &s.Link, &s.Sort, &s.Enabled, &s.CreatedAt); err != nil {
			return nil, err
		}
		out = append(out, s)
	}
	if out == nil {
		out = []HomeSection{}
	}
	return out, rows.Err()
}

func listCS(db *sql.DB, activeOnly bool) ([]CSChannel, error) {
	q := "SELECT id, kind, name, value, enabled, sort FROM cs_channels"
	if activeOnly {
		q += " WHERE enabled=1"
	}
	q += " ORDER BY sort ASC"
	rows, err := db.Query(q)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []CSChannel
	for rows.Next() {
		var c CSChannel
		if err := rows.Scan(&c.ID, &c.Kind, &c.Name, &c.Value, &c.Enabled, &c.Sort); err != nil {
			return nil, err
		}
		out = append(out, c)
	}
	if out == nil {
		out = []CSChannel{}
	}
	return out, rows.Err()
}

func listPaymentProviders(db *sql.DB, enabledOnly bool) ([]map[string]any, error) {
	q := "SELECT id, provider, name, enabled, config, sort FROM payment_channels"
	if enabledOnly {
		q += " WHERE enabled=1"
	}
	q += " ORDER BY sort ASC"
	rows, err := db.Query(q)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []map[string]any
	for rows.Next() {
		var id, provider, name string
		var enabled, sort int
		var config string
		if err := rows.Scan(&id, &provider, &name, &enabled, &config, &sort); err != nil {
			return nil, err
		}
		out = append(out, map[string]any{"id": id, "provider": provider, "name": name, "enabled": enabled, "sort": sort})
	}
	if out == nil {
		out = []map[string]any{}
	}
	return out, rows.Err()
}

// ---------- auth handlers ----------

func handleRegister(w http.ResponseWriter, r *http.Request) {
	db, err := getDB()
	if err != nil {
		writeErr(w, 500, "database unavailable")
		return
	}
	var req struct {
		Email    string `json:"email"`
		Phone    string `json:"phone"`
		Password string `json:"password"`
		Name     string `json:"name"`
	}
	if err := decodeJSON(r, &req); err != nil {
		writeErr(w, 400, "invalid request")
		return
	}
	req.Email = strings.TrimSpace(strings.ToLower(req.Email))
	req.Phone = strings.TrimSpace(req.Phone)
	if req.Email == "" && req.Phone == "" {
		writeErr(w, 400, "email or phone required")
		return
	}
	if len(req.Password) < 6 {
		writeErr(w, 400, "password must be at least 6 characters")
		return
	}
	id := newID()
	_, err = db.ExecContext(r.Context(),
		"INSERT INTO users (id, email, phone, password_hash, display_name, role) VALUES (?,?,?,?,?,?)",
		id, nullable(req.Email), nullable(req.Phone), hashPassword(req.Password), req.Name, "customer")
	if err != nil {
		writeErr(w, 409, "account already exists")
		return
	}
	token := issueSession(db, id)
	writeJSON(w, 200, map[string]any{"token": token, "user": userView(db, id)})
}

func handleLogin(w http.ResponseWriter, r *http.Request) {
	db, err := getDB()
	if err != nil {
		writeErr(w, 500, "database unavailable")
		return
	}
	var req struct {
		Account  string `json:"account"`
		Password string `json:"password"`
	}
	if err := decodeJSON(r, &req); err != nil {
		writeErr(w, 400, "invalid request")
		return
	}
	account := strings.TrimSpace(strings.ToLower(req.Account))
	var id, hash string
	err = db.QueryRowContext(r.Context(),
		"SELECT id, password_hash FROM users WHERE lower(email)=? OR lower(phone)=?", account, account).Scan(&id, &hash)
	if err != nil || !verifyPassword(req.Password, hash) {
		writeErr(w, 401, "invalid credentials")
		return
	}
	token := issueSession(db, id)
	writeJSON(w, 200, map[string]any{"token": token, "user": userView(db, id)})
}

// handleGoogle accepts an id_token and verifies it against Google's tokeninfo
// endpoint, then creates or binds a local user. Requires GOOGLE_CLIENT_ID param.
func handleGoogle(w http.ResponseWriter, r *http.Request) {
	db, err := getDB()
	if err != nil {
		writeErr(w, 500, "database unavailable")
		return
	}
	var req struct {
		Credential string `json:"credential"`
	}
	if err := decodeJSON(r, &req); err != nil || req.Credential == "" {
		writeErr(w, 400, "invalid request")
		return
	}
	params, err := function.ReadConfig()
	if err != nil {
		writeErr(w, 500, "config unavailable")
		return
	}
	clientID, _ := params.Get("GOOGLE_CLIENT_ID")
	if clientID == "" {
		writeErr(w, 503, "google sign-in is not configured")
		return
	}
	resp, err := http.Get("https://oauth2.googleapis.com/tokeninfo?id_token=" + req.Credential)
	if err != nil {
		writeErr(w, 502, "google verification failed")
		return
	}
	defer resp.Body.Close()
	var info struct {
		Aud    string `json:"aud"`
		Sub    string `json:"sub"`
		Email  string `json:"email"`
		Name   string `json:"name"`
		Err    string `json:"error"`
	}
	if err := json.NewDecoder(io.LimitReader(resp.Body, 1<<20)).Decode(&info); err != nil {
		writeErr(w, 502, "google verification failed")
		return
	}
	if info.Err != "" || info.Aud != clientID || info.Sub == "" {
		writeErr(w, 401, "google verification failed")
		return
	}
	email := strings.ToLower(strings.TrimSpace(info.Email))
	// find by google_id or email
	var id string
	err = db.QueryRowContext(r.Context(), "SELECT id FROM users WHERE google_id=? OR (email=? AND email IS NOT NULL)", info.Sub, nullable(email)).Scan(&id)
	if err != nil {
		id = newID()
		_, err = db.ExecContext(r.Context(),
			"INSERT INTO users (id, email, google_id, display_name, role) VALUES (?,?,?,?,?)",
			id, nullable(email), info.Sub, info.Name, "customer")
		if err != nil {
			writeErr(w, 500, "failed to create user")
			return
		}
	} else {
		_, _ = db.ExecContext(r.Context(), "UPDATE users SET google_id=?, display_name=? WHERE id=?", info.Sub, info.Name, id)
	}
	token := issueSession(db, id)
	writeJSON(w, 200, map[string]any{"token": token, "user": userView(db, id)})
}

func handleMe(w http.ResponseWriter, r *http.Request) {
	db, err := getDB()
	if err != nil {
		writeErr(w, 500, "database unavailable")
		return
	}
	uid, ok := authUser(r, db)
	if !ok {
		writeErr(w, 401, "unauthorized")
		return
	}
	writeJSON(w, 200, map[string]any{"user": userView(db, uid)})
}

func issueSession(db *sql.DB, userID string) string {
	token := newToken()
	_, _ = db.Exec("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?,?, datetime('now','+30 days'))",
		hashToken(token), userID)
	return token
}

func userView(db *sql.DB, id string) map[string]any {
	var email, phone, name sql.NullString
	var role, created string
	err := db.QueryRow("SELECT email, phone, display_name, role, created_at FROM users WHERE id=?", id).
		Scan(&email, &phone, &name, &role, &created)
	if err != nil {
		return map[string]any{"id": id}
	}
	return map[string]any{
		"id":           id,
		"email":        email.String,
		"phone":        phone.String,
		"display_name": name.String,
		"role":         role,
		"created_at":   created,
	}
}

func nullable(s string) any {
	if s == "" {
		return nil
	}
	return s
}

// ---------- quotes / orders / chat ----------

func handleCreateQuote(w http.ResponseWriter, r *http.Request) {
	db, err := getDB()
	if err != nil {
		writeErr(w, 500, "database unavailable")
		return
	}
	var req Quote
	if err := decodeJSON(r, &req); err != nil {
		writeErr(w, 400, "invalid request")
		return
	}
	if strings.TrimSpace(req.Email) == "" && strings.TrimSpace(req.Phone) == "" {
		writeErr(w, 400, "contact required")
		return
	}
	id := newID()
	uid, _ := authUser(r, db)
	_, err = db.ExecContext(r.Context(),
		"INSERT INTO quotes (id, user_id, product_id, product_title, quantity, name, email, phone, message, status) VALUES (?,?,?,?,?,?,?,?,?,?)",
		id, uid, req.ProductID, req.ProductTitle, req.Quantity, req.Name, req.Email, req.Phone, req.Message, "new")
	if err != nil {
		writeErr(w, 500, "failed to create quote")
		return
	}
	writeJSON(w, 200, map[string]any{"id": id, "status": "new"})
}

func handleCreateOrder(w http.ResponseWriter, r *http.Request) {
	db, err := getDB()
	if err != nil {
		writeErr(w, 500, "database unavailable")
		return
	}
	var req Order
	if err := decodeJSON(r, &req); err != nil {
		writeErr(w, 400, "invalid request")
		return
	}
	id := newID()
	uid, _ := authUser(r, db)
	items := req.Items
	if items == nil || string(items) == "" {
		items = json.RawMessage("[]")
	}
	_, err = db.ExecContext(r.Context(),
		"INSERT INTO orders (id, user_id, status, items, total_cents, currency, customer_name, customer_email, customer_phone, shipping_address, note) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
		id, uid, "pending", string(items), req.TotalCents, req.Currency, req.CustomerName, req.CustomerEmail, req.CustomerPhone, req.ShippingAddress, req.Note)
	if err != nil {
		writeErr(w, 500, "failed to create order")
		return
	}
	writeJSON(w, 200, map[string]any{"id": id, "status": "pending"})
}

func handleMyOrders(w http.ResponseWriter, r *http.Request) {
	db, err := getDB()
	if err != nil {
		writeErr(w, 500, "database unavailable")
		return
	}
	uid, ok := authUser(r, db)
	if !ok {
		writeErr(w, 401, "unauthorized")
		return
	}
	writeJSON(w, 200, listOrders(db, "WHERE user_id=?", uid))
}

func listOrders(db *sql.DB, where string, args ...any) []Order {
	rows, err := db.Query("SELECT id, user_id, status, items, total_cents, currency, customer_name, customer_email, customer_phone, shipping_address, note, payment_provider, payment_ref, tracking_no, shipped_at, created_at, updated_at FROM orders "+where+" ORDER BY created_at DESC", args...)
	if err != nil {
		return []Order{}
	}
	defer rows.Close()
	var out []Order
	for rows.Next() {
		var o Order
		var items string
		if err := rows.Scan(&o.ID, &o.UserID, &o.Status, &items, &o.TotalCents, &o.Currency, &o.CustomerName, &o.CustomerEmail, &o.CustomerPhone, &o.ShippingAddress, &o.Note, &o.PaymentProvider, &o.PaymentRef, &o.TrackingNo, &o.ShippedAt, &o.CreatedAt, &o.UpdatedAt); err != nil {
			continue
		}
		o.Items = json.RawMessage(items)
		out = append(out, o)
	}
	if out == nil {
		out = []Order{}
	}
	return out
}

func handlePaymentCheckout(w http.ResponseWriter, r *http.Request) {
	db, err := getDB()
	if err != nil {
		writeErr(w, 500, "database unavailable")
		return
	}
	var req struct {
		OrderID  string `json:"order_id"`
		Provider string `json:"provider"`
	}
	if err := decodeJSON(r, &req); err != nil {
		writeErr(w, 400, "invalid request")
		return
	}
	var enabled int
	var config string
	err = db.QueryRowContext(r.Context(), "SELECT enabled, config FROM payment_channels WHERE provider=?", req.Provider).Scan(&enabled, &config)
	if err != nil || enabled != 1 {
		writeErr(w, 404, "payment provider unavailable")
		return
	}
	var cfg map[string]string
	_ = json.Unmarshal([]byte(config), &cfg)
	if cfg == nil {
		cfg = map[string]string{}
	}
	instructions := map[string]string{}
	switch req.Provider {
	case "usdt":
		instructions["network"] = cfg["network"]
		instructions["address"] = cfg["address"]
	case "bank":
		instructions["account_name"] = cfg["account_name"]
		instructions["account_number"] = cfg["account_number"]
		instructions["bank_name"] = cfg["bank_name"]
		instructions["swift"] = cfg["swift"]
		instructions["note"] = cfg["note"]
	case "paypal":
		instructions["email"] = cfg["email"]
		if cfg["email"] != "" {
			instructions["link"] = "https://paypal.me/" + cfg["email"]
		}
	case "stripe":
		if cfg["secret_key"] == "" {
			instructions["note"] = "stripe not configured"
		} else {
			instructions["note"] = "stripe configured"
		}
	}
	_, _ = db.ExecContext(r.Context(), "UPDATE orders SET payment_provider=?, updated_at=datetime('now') WHERE id=?", req.Provider, req.OrderID)
	writeJSON(w, 200, map[string]any{"provider": req.Provider, "instructions": instructions})
}

func handleSendChat(w http.ResponseWriter, r *http.Request) {
	db, err := getDB()
	if err != nil {
		writeErr(w, 500, "database unavailable")
		return
	}
	uid, ok := authUser(r, db)
	if !ok {
		writeErr(w, 401, "unauthorized")
		return
	}
	var req struct {
		Content string `json:"content"`
	}
	if err := decodeJSON(r, &req); err != nil || strings.TrimSpace(req.Content) == "" {
		writeErr(w, 400, "content required")
		return
	}
	id := newID()
	_, err = db.ExecContext(r.Context(),
		"INSERT INTO chat_messages (id, user_id, sender, content, read) VALUES (?,?,?,?,?)",
		id, uid, "user", strings.TrimSpace(req.Content), 0)
	if err != nil {
		writeErr(w, 500, "failed to send")
		return
	}
	writeJSON(w, 200, map[string]any{"id": id})
}

func handleMyChat(w http.ResponseWriter, r *http.Request) {
	db, err := getDB()
	if err != nil {
		writeErr(w, 500, "database unavailable")
		return
	}
	uid, ok := authUser(r, db)
	if !ok {
		writeErr(w, 401, "unauthorized")
		return
	}
	writeJSON(w, 200, listChat(db, "WHERE user_id=? ORDER BY created_at ASC", uid))
}

func listChat(db *sql.DB, where string, args ...any) []ChatMessage {
	rows, err := db.Query("SELECT id, user_id, sender, content, read, created_at FROM chat_messages "+where, args...)
	if err != nil {
		return []ChatMessage{}
	}
	defer rows.Close()
	var out []ChatMessage
	for rows.Next() {
		var m ChatMessage
		if err := rows.Scan(&m.ID, &m.UserID, &m.Sender, &m.Content, &m.Read, &m.CreatedAt); err != nil {
			continue
		}
		out = append(out, m)
	}
	if out == nil {
		out = []ChatMessage{}
	}
	return out
}

// ---------- admin handlers ----------

func requireAdmin(w http.ResponseWriter, r *http.Request) bool {
	if !isAdmin(r) {
		writeErr(w, 403, "admin only")
		return false
	}
	return true
}

func handleAdminDashboard(w http.ResponseWriter, r *http.Request) {
	db, err := getDB()
	if err != nil {
		writeErr(w, 500, "database unavailable")
		return
	}
	if !requireAdmin(w, r) {
		return
	}
	var todayRevenue, monthRevenue, todayOrders, monthOrders, pendingShip, yearPendingShip, todayPendingShip, todayShipped, monthShipped, shippedTotal, pendingPay, totalOrders, productCount, catCount, userCount, newQuotes int64
	_ = db.QueryRowContext(r.Context(), "SELECT COALESCE(SUM(total_cents),0) FROM orders WHERE date(created_at)=date('now') AND status IN ('paid','shipped','completed')").Scan(&todayRevenue)
	_ = db.QueryRowContext(r.Context(), "SELECT COALESCE(SUM(total_cents),0) FROM orders WHERE created_at>=datetime('now','start of month') AND status IN ('paid','shipped','completed')").Scan(&monthRevenue)
	_ = db.QueryRowContext(r.Context(), "SELECT COUNT(*) FROM orders WHERE date(created_at)=date('now')").Scan(&todayOrders)
	_ = db.QueryRowContext(r.Context(), "SELECT COUNT(*) FROM orders WHERE created_at>=datetime('now','start of month')").Scan(&monthOrders)
	_ = db.QueryRowContext(r.Context(), "SELECT COUNT(*) FROM orders WHERE status='paid'").Scan(&pendingShip)
	_ = db.QueryRowContext(r.Context(), "SELECT COUNT(*) FROM orders WHERE status='paid' AND created_at>=datetime('now','start of year')").Scan(&yearPendingShip)
	_ = db.QueryRowContext(r.Context(), "SELECT COUNT(*) FROM orders WHERE status='paid' AND date(created_at)=date('now')").Scan(&todayPendingShip)
	_ = db.QueryRowContext(r.Context(), "SELECT COUNT(*) FROM orders WHERE date(shipped_at)=date('now')").Scan(&todayShipped)
	_ = db.QueryRowContext(r.Context(), "SELECT COUNT(*) FROM orders WHERE shipped_at>=datetime('now','start of month')").Scan(&monthShipped)
	_ = db.QueryRowContext(r.Context(), "SELECT COUNT(*) FROM orders WHERE status IN ('shipped','completed')").Scan(&shippedTotal)
	_ = db.QueryRowContext(r.Context(), "SELECT COUNT(*) FROM orders WHERE status='pending'").Scan(&pendingPay)
	_ = db.QueryRowContext(r.Context(), "SELECT COUNT(*) FROM orders").Scan(&totalOrders)
	_ = db.QueryRowContext(r.Context(), "SELECT COUNT(*) FROM products").Scan(&productCount)
	_ = db.QueryRowContext(r.Context(), "SELECT COUNT(*) FROM categories").Scan(&catCount)
	_ = db.QueryRowContext(r.Context(), "SELECT COUNT(*) FROM users").Scan(&userCount)
	_ = db.QueryRowContext(r.Context(), "SELECT COUNT(*) FROM quotes WHERE status='new'").Scan(&newQuotes)

	orderStatus := map[string]int64{"pending": 0, "paid": 0, "shipped": 0, "completed": 0, "cancelled": 0}
	statusRows, err := db.QueryContext(r.Context(), "SELECT status, COUNT(*) FROM orders GROUP BY status")
	if err == nil {
		defer statusRows.Close()
		for statusRows.Next() {
			var s string
			var c int64
			if statusRows.Scan(&s, &c) == nil {
				orderStatus[s] = c
			}
		}
	}

	trend := []map[string]any{}
	rows, err := db.QueryContext(r.Context(),
		"SELECT date(created_at) d, COALESCE(SUM(total_cents),0) s, COUNT(*) c FROM orders WHERE created_at >= datetime('now','-6 days','start of day') GROUP BY date(created_at) ORDER BY d ASC")
	if err == nil {
		defer rows.Close()
		seen := map[string]bool{}
		for rows.Next() {
			var d string
			var s, c int64
			if rows.Scan(&d, &s, &c) == nil {
				trend = append(trend, map[string]any{"date": d, "revenue": s, "orders": c})
				seen[d] = true
			}
		}
		for i := 6; i >= 0; i-- {
			d := time.Now().AddDate(0, 0, -i).Format("2006-01-02")
			if !seen[d] {
				trend = append(trend, map[string]any{"date": d, "revenue": 0, "orders": 0})
			}
		}
		sort.Slice(trend, func(a, b int) bool { return trend[a]["date"].(string) < trend[b]["date"].(string) })
	}

	recent := listOrders(db, "")
	if len(recent) > 8 {
		recent = recent[:8]
	}
	quotes := listQuotes(db)

	writeJSON(w, 200, map[string]any{
		"today_revenue":      todayRevenue,
		"month_revenue":      monthRevenue,
		"today_orders":       todayOrders,
		"month_orders":       monthOrders,
		"pending_ship":       pendingShip,
		"year_pending_ship":  yearPendingShip,
		"today_pending_ship": todayPendingShip,
		"today_shipped":      todayShipped,
		"month_shipped":      monthShipped,
		"shipped_total":      shippedTotal,
		"pending_pay":        pendingPay,
		"total_orders":       totalOrders,
		"products":           productCount,
		"categories":         catCount,
		"users":              userCount,
		"new_quotes":         newQuotes,
		"order_status":       orderStatus,
		"trend":              trend,
		"recent_orders":      recent,
		"recent_quotes":      quotes,
	})
}

func listQuotes(db *sql.DB) []Quote {
	rows, err := db.Query("SELECT id, user_id, product_id, product_title, quantity, name, email, phone, message, status, created_at FROM quotes ORDER BY created_at DESC")
	if err != nil {
		return []Quote{}
	}
	defer rows.Close()
	var out []Quote
	for rows.Next() {
		var q Quote
		if err := rows.Scan(&q.ID, &q.UserID, &q.ProductID, &q.ProductTitle, &q.Quantity, &q.Name, &q.Email, &q.Phone, &q.Message, &q.Status, &q.CreatedAt); err != nil {
			continue
		}
		out = append(out, q)
	}
	if out == nil {
		out = []Quote{}
	}
	return out
}


func handleAdminProducts(w http.ResponseWriter, r *http.Request) {
	db, err := getDB()
	if err != nil {
		writeErr(w, 500, "database unavailable")
		return
	}
	if !requireAdmin(w, r) {
		return
	}
	products, _ := listProducts(db, "", "", "", 1, 500, false, false)
	writeJSON(w, 200, products)
}

func handleAdminProductCreate(w http.ResponseWriter, r *http.Request) {
	db, err := getDB()
	if err != nil {
		writeErr(w, 500, "database unavailable")
		return
	}
	if !requireAdmin(w, r) {
		return
	}
	var req Product
	if err := decodeJSON(r, &req); err != nil {
		writeErr(w, 400, "invalid request")
		return
	}
	if strings.TrimSpace(req.Title) == "" {
		writeErr(w, 400, "title required")
		return
	}
	id := newID()
	_, err = db.ExecContext(r.Context(),
		"INSERT INTO products (id, category_id, title, title_i18n, summary, summary_i18n, description, description_i18n, price_cents, currency, unit, stock, images, purity, cas, active, featured, sort) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
		id, req.CategoryID, req.Title, i18nToJSON(req.TitleI18n), req.Summary, i18nToJSON(req.SummaryI18n), req.Description, i18nToJSON(req.DescriptionI18n), req.PriceCents, firstNonEmpty(req.Currency, "USD"), firstNonEmpty(req.Unit, "vial"), req.Stock, arrToJSON(req.Images), req.Purity, req.Cas, req.Active, req.Featured, req.Sort)
	if err != nil {
		writeErr(w, 500, "failed to create product")
		return
	}
	writeJSON(w, 200, map[string]any{"id": id})
}

func handleAdminProductUpdate(w http.ResponseWriter, r *http.Request) {
	db, err := getDB()
	if err != nil {
		writeErr(w, 500, "database unavailable")
		return
	}
	if !requireAdmin(w, r) {
		return
	}
	id := r.PathValue("id")
	var req Product
	if err := decodeJSON(r, &req); err != nil {
		writeErr(w, 400, "invalid request")
		return
	}
	_, err = db.ExecContext(r.Context(),
		"UPDATE products SET category_id=?, title=?, title_i18n=?, summary=?, summary_i18n=?, description=?, description_i18n=?, price_cents=?, currency=?, unit=?, stock=?, images=?, purity=?, cas=?, active=?, featured=?, sort=?, updated_at=datetime('now') WHERE id=?",
		req.CategoryID, req.Title, i18nToJSON(req.TitleI18n), req.Summary, i18nToJSON(req.SummaryI18n), req.Description, i18nToJSON(req.DescriptionI18n), req.PriceCents, req.Currency, req.Unit, req.Stock, arrToJSON(req.Images), req.Purity, req.Cas, req.Active, req.Featured, req.Sort, id)
	if err != nil {
		writeErr(w, 500, "failed to update product")
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true})
}

func handleAdminProductDelete(w http.ResponseWriter, r *http.Request) {
	db, err := getDB()
	if err != nil {
		writeErr(w, 500, "database unavailable")
		return
	}
	if !requireAdmin(w, r) {
		return
	}
	_, _ = db.ExecContext(r.Context(), "DELETE FROM products WHERE id=?", r.PathValue("id"))
	writeJSON(w, 200, map[string]any{"ok": true})
}

func handleAdminCategories(w http.ResponseWriter, r *http.Request) {
	db, err := getDB()
	if err != nil {
		writeErr(w, 500, "database unavailable")
		return
	}
	if !requireAdmin(w, r) {
		return
	}
	cats, _ := listCategories(db, false)
	writeJSON(w, 200, cats)
}

func handleAdminCategoryCreate(w http.ResponseWriter, r *http.Request) {
	db, err := getDB()
	if err != nil {
		writeErr(w, 500, "database unavailable")
		return
	}
	if !requireAdmin(w, r) {
		return
	}
	var req Category
	if err := decodeJSON(r, &req); err != nil || strings.TrimSpace(req.Name) == "" {
		writeErr(w, 400, "name required")
		return
	}
	id := newID()
	_, err = db.ExecContext(r.Context(),
		"INSERT INTO categories (id, name, name_i18n, slug, sort, active) VALUES (?,?,?,?,?,?)",
		id, req.Name, i18nToJSON(req.NameI18n), req.Slug, req.Sort, req.Active)
	if err != nil {
		writeErr(w, 500, "failed to create category")
		return
	}
	writeJSON(w, 200, map[string]any{"id": id})
}

func handleAdminCategoryUpdate(w http.ResponseWriter, r *http.Request) {
	db, err := getDB()
	if err != nil {
		writeErr(w, 500, "database unavailable")
		return
	}
	if !requireAdmin(w, r) {
		return
	}
	id := r.PathValue("id")
	var req Category
	if err := decodeJSON(r, &req); err != nil {
		writeErr(w, 400, "invalid request")
		return
	}
	_, _ = db.ExecContext(r.Context(),
		"UPDATE categories SET name=?, name_i18n=?, slug=?, sort=?, active=? WHERE id=?",
		req.Name, i18nToJSON(req.NameI18n), req.Slug, req.Sort, req.Active, id)
	writeJSON(w, 200, map[string]any{"ok": true})
}

func handleAdminCategoryDelete(w http.ResponseWriter, r *http.Request) {
	db, err := getDB()
	if err != nil {
		writeErr(w, 500, "database unavailable")
		return
	}
	if !requireAdmin(w, r) {
		return
	}
	_, _ = db.ExecContext(r.Context(), "DELETE FROM categories WHERE id=?", r.PathValue("id"))
	writeJSON(w, 200, map[string]any{"ok": true})
}

func handleAdminActivities(w http.ResponseWriter, r *http.Request) {
	db, err := getDB()
	if err != nil {
		writeErr(w, 500, "database unavailable")
		return
	}
	if !requireAdmin(w, r) {
		return
	}
	acts, _ := listActivities(db, false)
	writeJSON(w, 200, acts)
}

func handleAdminActivityCreate(w http.ResponseWriter, r *http.Request) {
	db, err := getDB()
	if err != nil {
		writeErr(w, 500, "database unavailable")
		return
	}
	if !requireAdmin(w, r) {
		return
	}
	var req Activity
	if err := decodeJSON(r, &req); err != nil {
		writeErr(w, 400, "invalid request")
		return
	}
	id := newID()
	_, err = db.ExecContext(r.Context(),
		"INSERT INTO activities (id, title, title_i18n, subtitle, subtitle_i18n, image, link, sort, active) VALUES (?,?,?,?,?,?,?,?,?)",
		id, req.Title, i18nToJSON(req.TitleI18n), req.Subtitle, i18nToJSON(req.SubtitleI18n), req.Image, req.Link, req.Sort, req.Active)
	if err != nil {
		writeErr(w, 500, "failed to create activity")
		return
	}
	writeJSON(w, 200, map[string]any{"id": id})
}

func handleAdminActivityUpdate(w http.ResponseWriter, r *http.Request) {
	db, err := getDB()
	if err != nil {
		writeErr(w, 500, "database unavailable")
		return
	}
	if !requireAdmin(w, r) {
		return
	}
	id := r.PathValue("id")
	var req Activity
	if err := decodeJSON(r, &req); err != nil {
		writeErr(w, 400, "invalid request")
		return
	}
	_, _ = db.ExecContext(r.Context(),
		"UPDATE activities SET title=?, title_i18n=?, subtitle=?, subtitle_i18n=?, image=?, link=?, sort=?, active=? WHERE id=?",
		req.Title, i18nToJSON(req.TitleI18n), req.Subtitle, i18nToJSON(req.SubtitleI18n), req.Image, req.Link, req.Sort, req.Active, id)
	writeJSON(w, 200, map[string]any{"ok": true})
}

func handleAdminActivityDelete(w http.ResponseWriter, r *http.Request) {
	db, err := getDB()
	if err != nil {
		writeErr(w, 500, "database unavailable")
		return
	}
	if !requireAdmin(w, r) {
		return
	}
	_, _ = db.ExecContext(r.Context(), "DELETE FROM activities WHERE id=?", r.PathValue("id"))
	writeJSON(w, 200, map[string]any{"ok": true})
}

func handleAdminSections(w http.ResponseWriter, r *http.Request) {
	db, err := getDB()
	if err != nil {
		writeErr(w, 500, "database unavailable")
		return
	}
	if !requireAdmin(w, r) {
		return
	}
	sections, err := listHomeSections(db, false)
	if err != nil {
		writeErr(w, 500, "failed to list sections")
		return
	}
	writeJSON(w, 200, sections)
}

func handleAdminSectionCreate(w http.ResponseWriter, r *http.Request) {
	db, err := getDB()
	if err != nil {
		writeErr(w, 500, "database unavailable")
		return
	}
	if !requireAdmin(w, r) {
		return
	}
	var req HomeSection
	if err := decodeJSON(r, &req); err != nil {
		writeErr(w, 400, "invalid request")
		return
	}
	key := strings.TrimSpace(req.Key)
	if key == "" {
		key = "sec_" + newID()
	}
	_, err = db.ExecContext(r.Context(),
		"INSERT INTO home_sections (id, key, title, subtitle, content, image, link, sort, enabled) VALUES (?,?,?,?,?,?,?,?,?)",
		newID(), key, req.Title, req.Subtitle, req.Content, req.Image, req.Link, req.Sort, req.Enabled)
	if err != nil {
		writeErr(w, 500, "failed to create section")
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true})
}

func handleAdminSectionUpdate(w http.ResponseWriter, r *http.Request) {
	db, err := getDB()
	if err != nil {
		writeErr(w, 500, "database unavailable")
		return
	}
	if !requireAdmin(w, r) {
		return
	}
	id := r.PathValue("id")
	var req HomeSection
	if err := decodeJSON(r, &req); err != nil {
		writeErr(w, 400, "invalid request")
		return
	}
	_, _ = db.ExecContext(r.Context(),
		"UPDATE home_sections SET key=?, title=?, subtitle=?, content=?, image=?, link=?, sort=?, enabled=? WHERE id=?",
		req.Key, req.Title, req.Subtitle, req.Content, req.Image, req.Link, req.Sort, req.Enabled, id)
	writeJSON(w, 200, map[string]any{"ok": true})
}

func handleAdminSectionDelete(w http.ResponseWriter, r *http.Request) {
	db, err := getDB()
	if err != nil {
		writeErr(w, 500, "database unavailable")
		return
	}
	if !requireAdmin(w, r) {
		return
	}
	_, _ = db.ExecContext(r.Context(), "DELETE FROM home_sections WHERE id=?", r.PathValue("id"))
	writeJSON(w, 200, map[string]any{"ok": true})
}

func handleAdminPayment(w http.ResponseWriter, r *http.Request) {
	db, err := getDB()
	if err != nil {
		writeErr(w, 500, "database unavailable")
		return
	}
	if !requireAdmin(w, r) {
		return
	}
	rows, err := db.Query("SELECT id, provider, name, enabled, config, sort FROM payment_channels ORDER BY sort ASC")
	if err != nil {
		writeErr(w, 500, "failed")
		return
	}
	defer rows.Close()
	var out []map[string]any
	for rows.Next() {
		var id, provider, name, config string
		var enabled, sort int
		_ = rows.Scan(&id, &provider, &name, &enabled, &config, &sort)
		out = append(out, map[string]any{
			"id": id, "provider": provider, "name": name, "enabled": enabled, "sort": sort,
			"config": maskedConfig(provider, config),
		})
	}
	if out == nil {
		out = []map[string]any{}
	}
	writeJSON(w, 200, out)
}

func maskedConfig(provider, config string) map[string]string {
	var cfg map[string]string
	_ = json.Unmarshal([]byte(config), &cfg)
	if cfg == nil {
		cfg = map[string]string{}
	}
	if provider == "stripe" {
		for _, k := range []string{"secret_key", "webhook_secret"} {
			if cfg[k] != "" {
				cfg[k] = "••••••••"
			}
		}
	}
	return cfg
}

func handleAdminPaymentUpdate(w http.ResponseWriter, r *http.Request) {
	db, err := getDB()
	if err != nil {
		writeErr(w, 500, "database unavailable")
		return
	}
	if !requireAdmin(w, r) {
		return
	}
	id := r.PathValue("id")
	var req struct {
		Enabled int             `json:"enabled"`
		Config  json.RawMessage `json:"config"`
	}
	if err := decodeJSON(r, &req); err != nil {
		writeErr(w, 400, "invalid request")
		return
	}
	cfg := "{}"
	if req.Config != nil && string(req.Config) != "" && string(req.Config) != "null" {
		var m map[string]string
		if json.Unmarshal(req.Config, &m) == nil {
			cfg = i18nToJSON(m)
		}
	}
	_, _ = db.ExecContext(r.Context(), "UPDATE payment_channels SET enabled=?, config=? WHERE id=?", req.Enabled, cfg, id)
	writeJSON(w, 200, map[string]any{"ok": true})
}

func handleAdminCS(w http.ResponseWriter, r *http.Request) {
	db, err := getDB()
	if err != nil {
		writeErr(w, 500, "database unavailable")
		return
	}
	if !requireAdmin(w, r) {
		return
	}
	cs, _ := listCS(db, false)
	writeJSON(w, 200, cs)
}

func handleAdminCSCreate(w http.ResponseWriter, r *http.Request) {
	db, err := getDB()
	if err != nil {
		writeErr(w, 500, "database unavailable")
		return
	}
	if !requireAdmin(w, r) {
		return
	}
	var req CSChannel
	if err := decodeJSON(r, &req); err != nil {
		writeErr(w, 400, "invalid request")
		return
	}
	id := newID()
	_, _ = db.ExecContext(r.Context(),
		"INSERT INTO cs_channels (id, kind, name, value, enabled, sort) VALUES (?,?,?,?,?,?)",
		id, req.Kind, req.Name, req.Value, req.Enabled, req.Sort)
	writeJSON(w, 200, map[string]any{"id": id})
}

func handleAdminCSUpdate(w http.ResponseWriter, r *http.Request) {
	db, err := getDB()
	if err != nil {
		writeErr(w, 500, "database unavailable")
		return
	}
	if !requireAdmin(w, r) {
		return
	}
	id := r.PathValue("id")
	var req CSChannel
	if err := decodeJSON(r, &req); err != nil {
		writeErr(w, 400, "invalid request")
		return
	}
	_, _ = db.ExecContext(r.Context(),
		"UPDATE cs_channels SET kind=?, name=?, value=?, enabled=?, sort=? WHERE id=?",
		req.Kind, req.Name, req.Value, req.Enabled, req.Sort, id)
	writeJSON(w, 200, map[string]any{"ok": true})
}

func handleAdminCSDelete(w http.ResponseWriter, r *http.Request) {
	db, err := getDB()
	if err != nil {
		writeErr(w, 500, "database unavailable")
		return
	}
	if !requireAdmin(w, r) {
		return
	}
	_, _ = db.ExecContext(r.Context(), "DELETE FROM cs_channels WHERE id=?", r.PathValue("id"))
	writeJSON(w, 200, map[string]any{"ok": true})
}

func handleAdminOrders(w http.ResponseWriter, r *http.Request) {
	db, err := getDB()
	if err != nil {
		writeErr(w, 500, "database unavailable")
		return
	}
	if !requireAdmin(w, r) {
		return
	}
	writeJSON(w, 200, listOrders(db, ""))
}

func handleAdminOrderUpdate(w http.ResponseWriter, r *http.Request) {
	db, err := getDB()
	if err != nil {
		writeErr(w, 500, "database unavailable")
		return
	}
	if !requireAdmin(w, r) {
		return
	}
	id := r.PathValue("id")
	var req struct {
		Status string `json:"status"`
	}
	if err := decodeJSON(r, &req); err != nil {
		writeErr(w, 400, "invalid request")
		return
	}
	_, _ = db.ExecContext(r.Context(), "UPDATE orders SET status=?, updated_at=datetime('now') WHERE id=?", req.Status, id)
	writeJSON(w, 200, map[string]any{"ok": true})
}

func handleAdminOrderShip(w http.ResponseWriter, r *http.Request) {
	db, err := getDB()
	if err != nil {
		writeErr(w, 500, "database unavailable")
		return
	}
	if !requireAdmin(w, r) {
		return
	}
	id := r.PathValue("id")
	var req struct {
		TrackingNo string `json:"tracking_no"`
	}
	_ = decodeJSON(r, &req)
	_, _ = db.ExecContext(r.Context(),
		"UPDATE orders SET status='shipped', tracking_no=?, shipped_at=datetime('now'), updated_at=datetime('now') WHERE id=?",
		strings.TrimSpace(req.TrackingNo), id)
	writeJSON(w, 200, map[string]any{"ok": true})
}

func handleAdminQuotes(w http.ResponseWriter, r *http.Request) {
	db, err := getDB()
	if err != nil {
		writeErr(w, 500, "database unavailable")
		return
	}
	if !requireAdmin(w, r) {
		return
	}
	rows, err := db.Query("SELECT id, user_id, product_id, product_title, quantity, name, email, phone, message, status, created_at FROM quotes ORDER BY created_at DESC")
	if err != nil {
		writeErr(w, 500, "failed")
		return
	}
	defer rows.Close()
	var out []Quote
	for rows.Next() {
		var q Quote
		if err := rows.Scan(&q.ID, &q.UserID, &q.ProductID, &q.ProductTitle, &q.Quantity, &q.Name, &q.Email, &q.Phone, &q.Message, &q.Status, &q.CreatedAt); err != nil {
			continue
		}
		out = append(out, q)
	}
	if out == nil {
		out = []Quote{}
	}
	writeJSON(w, 200, out)
}

func handleAdminQuoteUpdate(w http.ResponseWriter, r *http.Request) {
	db, err := getDB()
	if err != nil {
		writeErr(w, 500, "database unavailable")
		return
	}
	if !requireAdmin(w, r) {
		return
	}
	id := r.PathValue("id")
	var req struct {
		Status string `json:"status"`
	}
	_ = decodeJSON(r, &req)
	_, _ = db.ExecContext(r.Context(), "UPDATE quotes SET status=? WHERE id=?", req.Status, id)
	writeJSON(w, 200, map[string]any{"ok": true})
}

func handleAdminUsers(w http.ResponseWriter, r *http.Request) {
	db, err := getDB()
	if err != nil {
		writeErr(w, 500, "database unavailable")
		return
	}
	if !requireAdmin(w, r) {
		return
	}
	rows, err := db.Query("SELECT id, email, phone, display_name, role, created_at FROM users ORDER BY created_at DESC")
	if err != nil {
		writeErr(w, 500, "failed")
		return
	}
	defer rows.Close()
	var out []map[string]any
	for rows.Next() {
		var id string
		var email, phone, name, role, created sql.NullString
		if err := rows.Scan(&id, &email, &phone, &name, &role, &created); err != nil {
			continue
		}
		out = append(out, map[string]any{
			"id": id, "email": email.String, "phone": phone.String,
			"display_name": name.String, "role": role.String, "created_at": created.String,
		})
	}
	if out == nil {
		out = []map[string]any{}
	}
	writeJSON(w, 200, out)
}

func handleAdminSettings(w http.ResponseWriter, r *http.Request) {
	db, err := getDB()
	if err != nil {
		writeErr(w, 500, "database unavailable")
		return
	}
	if !requireAdmin(w, r) {
		return
	}
	m, _ := settingsMap(db)
	writeJSON(w, 200, m)
}

func handleAdminSettingsUpdate(w http.ResponseWriter, r *http.Request) {
	db, err := getDB()
	if err != nil {
		writeErr(w, 500, "database unavailable")
		return
	}
	if !requireAdmin(w, r) {
		return
	}
	var req map[string]string
	if err := decodeJSON(r, &req); err != nil {
		writeErr(w, 400, "invalid request")
		return
	}
	// only allow known setting keys
	allowed := map[string]bool{
		"store_name": true, "store_name_zh": true, "store_tagline_en": true, "store_tagline_zh": true,
		"support_email": true, "default_currency": true, "languages": true,
		"google_client_id": true, "contact_whatsapp": true, "contact_telegram": true,
		"footer_about_en": true, "footer_about_zh": true,
		"theme_color": true, "logo_url": true, "custom_domain": true,
	}
	keys := make([]string, 0, len(req))
	for k := range req {
		keys = append(keys, k)
	}
	sort.Strings(keys)
	for _, k := range keys {
		if !allowed[k] {
			continue
		}
		_, _ = db.ExecContext(r.Context(),
			"INSERT INTO settings (key, value, updated_at) VALUES (?,?, datetime('now')) ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at",
			k, req[k])
	}
	writeJSON(w, 200, map[string]any{"ok": true})
}

func handleAdminChatConversations(w http.ResponseWriter, r *http.Request) {
	db, err := getDB()
	if err != nil {
		writeErr(w, 500, "database unavailable")
		return
	}
	if !requireAdmin(w, r) {
		return
	}
	rows, err := db.Query(`SELECT m.user_id, u.email, u.phone, u.display_name,
		(SELECT content FROM chat_messages x WHERE x.user_id=m.user_id ORDER BY created_at DESC LIMIT 1) AS last_msg,
		(SELECT MAX(created_at) FROM chat_messages x WHERE x.user_id=m.user_id) AS last_at,
		(SELECT COUNT(*) FROM chat_messages x WHERE x.user_id=m.user_id AND x.sender='user' AND x.read=0) AS unread
		FROM chat_messages m LEFT JOIN users u ON u.id=m.user_id
		GROUP BY m.user_id ORDER BY last_at DESC`)
	if err != nil {
		writeErr(w, 500, "failed")
		return
	}
	defer rows.Close()
	var out []map[string]any
	for rows.Next() {
		var uid string
		var email, phone, name, lastMsg, lastAt sql.NullString
		var unread int
		if err := rows.Scan(&uid, &email, &phone, &name, &lastMsg, &lastAt, &unread); err != nil {
			continue
		}
		out = append(out, map[string]any{
			"user_id": uid, "email": email.String, "phone": phone.String,
			"display_name": name.String, "last_message": lastMsg.String,
			"last_at": lastAt.String, "unread": unread,
		})
	}
	if out == nil {
		out = []map[string]any{}
	}
	writeJSON(w, 200, out)
}

func handleAdminChatMessages(w http.ResponseWriter, r *http.Request) {
	db, err := getDB()
	if err != nil {
		writeErr(w, 500, "database unavailable")
		return
	}
	if !requireAdmin(w, r) {
		return
	}
	uid := r.URL.Query().Get("user_id")
	_, _ = db.ExecContext(r.Context(), "UPDATE chat_messages SET read=1 WHERE user_id=? AND sender='user'", uid)
	writeJSON(w, 200, listChat(db, "WHERE user_id=? ORDER BY created_at ASC", uid))
}

func handleAdminChatReply(w http.ResponseWriter, r *http.Request) {
	db, err := getDB()
	if err != nil {
		writeErr(w, 500, "database unavailable")
		return
	}
	if !requireAdmin(w, r) {
		return
	}
	var req struct {
		UserID  string `json:"user_id"`
		Content string `json:"content"`
	}
	if err := decodeJSON(r, &req); err != nil || strings.TrimSpace(req.Content) == "" || req.UserID == "" {
		writeErr(w, 400, "user_id and content required")
		return
	}
	id := newID()
	_, err = db.ExecContext(r.Context(),
		"INSERT INTO chat_messages (id, user_id, sender, content, read) VALUES (?,?,?,?,?)",
		id, req.UserID, "admin", strings.TrimSpace(req.Content), 0)
	if err != nil {
		writeErr(w, 500, "failed")
		return
	}
	writeJSON(w, 200, map[string]any{"id": id})
}

// ---------- domain management ----------

func listDomains(db *sql.DB) []Domain {
	rows, err := db.Query("SELECT id, domain, is_primary, status, created_at FROM domains ORDER BY is_primary DESC, created_at ASC")
	if err != nil {
		return []Domain{}
	}
	defer rows.Close()
	var out []Domain
	for rows.Next() {
		var d Domain
		if err := rows.Scan(&d.ID, &d.Domain, &d.IsPrimary, &d.Status, &d.CreatedAt); err != nil {
			continue
		}
		out = append(out, d)
	}
	if out == nil {
		out = []Domain{}
	}
	return out
}

func normalizeDomain(s string) string {
	s = strings.TrimSpace(strings.ToLower(s))
	s = strings.TrimPrefix(s, "https://")
	s = strings.TrimPrefix(s, "http://")
	s = strings.TrimPrefix(s, "www.")
	s = strings.TrimSuffix(s, "/")
	return strings.TrimSpace(s)
}

func handleAdminDomains(w http.ResponseWriter, r *http.Request) {
	db, err := getDB()
	if err != nil {
		writeErr(w, 500, "database unavailable")
		return
	}
	if !requireAdmin(w, r) {
		return
	}
	writeJSON(w, 200, listDomains(db))
}

func handleAdminDomainCreate(w http.ResponseWriter, r *http.Request) {
	db, err := getDB()
	if err != nil {
		writeErr(w, 500, "database unavailable")
		return
	}
	if !requireAdmin(w, r) {
		return
	}
	var req struct {
		Domain string `json:"domain"`
	}
	if err := decodeJSON(r, &req); err != nil {
		writeErr(w, 400, "invalid request")
		return
	}
	domain := normalizeDomain(req.Domain)
	if domain == "" || !strings.Contains(domain, ".") {
		writeErr(w, 400, "请输入有效域名，例如 shop.example.com")
		return
	}
	var exists int
	_ = db.QueryRowContext(r.Context(), "SELECT COUNT(*) FROM domains WHERE domain=?", domain).Scan(&exists)
	if exists > 0 {
		writeErr(w, 409, "该域名已添加")
		return
	}
	id := newID()
	_, err = db.ExecContext(r.Context(), "INSERT INTO domains (id, domain, is_primary, status) VALUES (?,?,?,?)", id, domain, 0, "pending")
	if err != nil {
		writeErr(w, 500, "添加失败")
		return
	}
	writeJSON(w, 200, map[string]any{"id": id, "domain": domain})
}

func handleAdminDomainDelete(w http.ResponseWriter, r *http.Request) {
	db, err := getDB()
	if err != nil {
		writeErr(w, 500, "database unavailable")
		return
	}
	if !requireAdmin(w, r) {
		return
	}
	_, _ = db.ExecContext(r.Context(), "DELETE FROM domains WHERE id=?", r.PathValue("id"))
	writeJSON(w, 200, map[string]any{"ok": true})
}

func handleAdminDomainPrimary(w http.ResponseWriter, r *http.Request) {
	db, err := getDB()
	if err != nil {
		writeErr(w, 500, "database unavailable")
		return
	}
	if !requireAdmin(w, r) {
		return
	}
	id := r.PathValue("id")
	var domain string
	if err := db.QueryRowContext(r.Context(), "SELECT domain FROM domains WHERE id=?", id).Scan(&domain); err != nil || domain == "" {
		writeErr(w, 404, "域名不存在")
		return
	}
	_, _ = db.ExecContext(r.Context(), "UPDATE domains SET is_primary=0")
	_, _ = db.ExecContext(r.Context(), "UPDATE domains SET is_primary=1, status='active' WHERE id=?", id)
	_, _ = db.ExecContext(r.Context(),
		"INSERT INTO settings (key, value, updated_at) VALUES ('custom_domain', ?, datetime('now')) ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at", domain)
	writeJSON(w, 200, map[string]any{"ok": true, "domain": domain})
}

// ---------- main ----------

func main() {
	mux := http.NewServeMux()

	// public storefront
	mux.HandleFunc("GET /api/health", handleHealth)
	mux.HandleFunc("GET /api/store", handleStore)
	mux.HandleFunc("GET /api/categories", handleCategories)
	mux.HandleFunc("GET /api/products", handleProducts)
	mux.HandleFunc("GET /api/products/{id}", handleProductDetail)
	mux.HandleFunc("GET /api/activities", handleActivities)
	mux.HandleFunc("GET /api/cs-channels", handleCSChannels)
	mux.HandleFunc("GET /api/payment/providers", func(w http.ResponseWriter, r *http.Request) {
		db, err := getDB()
		if err != nil {
			writeErr(w, 500, "database unavailable")
			return
		}
		p, _ := listPaymentProviders(db, true)
		writeJSON(w, 200, p)
	})

	// auth
	mux.HandleFunc("POST /api/auth/register", handleRegister)
	mux.HandleFunc("POST /api/auth/login", handleLogin)
	mux.HandleFunc("POST /api/auth/google", handleGoogle)
	mux.HandleFunc("GET /api/auth/me", handleMe)

	// quote / order / payment / chat
	mux.HandleFunc("POST /api/quotes", handleCreateQuote)
	mux.HandleFunc("POST /api/orders", handleCreateOrder)
	mux.HandleFunc("GET /api/orders/mine", handleMyOrders)
	mux.HandleFunc("POST /api/payment/checkout", handlePaymentCheckout)
	mux.HandleFunc("POST /api/chat/messages", handleSendChat)
	mux.HandleFunc("GET /api/chat/messages", handleMyChat)

	// admin
	mux.HandleFunc("GET /api/admin/dashboard", handleAdminDashboard)
	mux.HandleFunc("GET /api/admin/products", handleAdminProducts)
	mux.HandleFunc("POST /api/admin/products", handleAdminProductCreate)
	mux.HandleFunc("PUT /api/admin/products/{id}", handleAdminProductUpdate)
	mux.HandleFunc("DELETE /api/admin/products/{id}", handleAdminProductDelete)
	mux.HandleFunc("GET /api/admin/categories", handleAdminCategories)
	mux.HandleFunc("POST /api/admin/categories", handleAdminCategoryCreate)
	mux.HandleFunc("PUT /api/admin/categories/{id}", handleAdminCategoryUpdate)
	mux.HandleFunc("DELETE /api/admin/categories/{id}", handleAdminCategoryDelete)
	mux.HandleFunc("GET /api/admin/activities", handleAdminActivities)
	mux.HandleFunc("POST /api/admin/activities", handleAdminActivityCreate)
	mux.HandleFunc("PUT /api/admin/activities/{id}", handleAdminActivityUpdate)
	mux.HandleFunc("DELETE /api/admin/activities/{id}", handleAdminActivityDelete)
	mux.HandleFunc("GET /api/admin/sections", handleAdminSections)
	mux.HandleFunc("POST /api/admin/sections", handleAdminSectionCreate)
	mux.HandleFunc("PUT /api/admin/sections/{id}", handleAdminSectionUpdate)
	mux.HandleFunc("DELETE /api/admin/sections/{id}", handleAdminSectionDelete)
	mux.HandleFunc("GET /api/admin/payment", handleAdminPayment)
	mux.HandleFunc("PUT /api/admin/payment/{id}", handleAdminPaymentUpdate)
	mux.HandleFunc("GET /api/admin/cs", handleAdminCS)
	mux.HandleFunc("POST /api/admin/cs", handleAdminCSCreate)
	mux.HandleFunc("PUT /api/admin/cs/{id}", handleAdminCSUpdate)
	mux.HandleFunc("DELETE /api/admin/cs/{id}", handleAdminCSDelete)
	mux.HandleFunc("GET /api/admin/orders", handleAdminOrders)
	mux.HandleFunc("PUT /api/admin/orders/{id}", handleAdminOrderUpdate)
	mux.HandleFunc("PUT /api/admin/orders/{id}/ship", handleAdminOrderShip)
	mux.HandleFunc("GET /api/admin/quotes", handleAdminQuotes)
	mux.HandleFunc("PUT /api/admin/quotes/{id}", handleAdminQuoteUpdate)
	mux.HandleFunc("GET /api/admin/users", handleAdminUsers)
	mux.HandleFunc("GET /api/admin/settings", handleAdminSettings)
	mux.HandleFunc("PUT /api/admin/settings", handleAdminSettingsUpdate)
	mux.HandleFunc("GET /api/admin/domains", handleAdminDomains)
	mux.HandleFunc("POST /api/admin/domains", handleAdminDomainCreate)
	mux.HandleFunc("DELETE /api/admin/domains/{id}", handleAdminDomainDelete)
	mux.HandleFunc("PUT /api/admin/domains/{id}/primary", handleAdminDomainPrimary)
	mux.HandleFunc("GET /api/admin/chat/conversations", handleAdminChatConversations)
	mux.HandleFunc("GET /api/admin/chat/messages", handleAdminChatMessages)
	mux.HandleFunc("POST /api/admin/chat/reply", handleAdminChatReply)

	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}
	log.Println("peptashop backend listening on :" + port)
	if err := http.ListenAndServe(":"+port, mux); err != nil {
		log.Fatal(err)
	}
}
