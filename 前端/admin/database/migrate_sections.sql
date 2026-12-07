CREATE TABLE IF NOT EXISTS home_sections (
  id TEXT PRIMARY KEY,
  key TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  subtitle TEXT NOT NULL DEFAULT '',
  content TEXT NOT NULL DEFAULT '',
  image TEXT NOT NULL DEFAULT '',
  link TEXT NOT NULL DEFAULT '',
  sort INTEGER NOT NULL DEFAULT 0,
  enabled INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

INSERT OR IGNORE INTO home_sections (id, key, title, subtitle, content, image, link, sort, enabled) VALUES
('sec_hero','hero','Premium Research Peptides','High-purity reference standards for cosmetic, anti-aging and metabolic research.','','','#/quote',0,1),
('sec_about','about','Why PeptaShop','Quality you can verify','Every batch ships with a certificate of analysis (COA) and full traceability, so you always know exactly what you are researching.','','#/quote',1,1),
('sec_shipping','shipping','Global Shipping','Discreet, tracked and insured','We ship worldwide with temperature-controlled packaging and provide tracking on every order.','','#/quote',2,1),
('sec_quality','quality','Quality Control','Tested for purity and identity','Independent HPLC and mass spectrometry testing on every production run before release.','','#/quote',3,1);
