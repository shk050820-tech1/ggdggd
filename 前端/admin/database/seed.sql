-- 基础设置
INSERT INTO settings (key, value) VALUES
('store_name', 'PeptaShop'),
('store_tagline_en', 'Research-grade peptide sourcing & formulation'),
('store_tagline_zh', '科研级多肽原料与配方供应'),
('support_email', 'support@peptashop.com'),
('default_currency', 'USD'),
('languages', '["en","zh","es","pt","ru","ar"]'),
('google_client_id', ''),
('contact_whatsapp', ''),
('contact_telegram', ''),
('footer_about_en', 'PeptaShop helps customers explore peptide products and coordinate documentation requests across research, formulation, and B2B purchasing workflows.'),
('footer_about_zh', 'PeptaShop 面向科研、配方与 B2B 采购场景，提供多肽产品目录、文档支持与询价服务。');

-- 分类（7 大产品家族）
INSERT INTO categories (id, name, name_i18n, slug, sort, active) VALUES
('cat-cosmetic', 'Cosmetic Peptides', '{"en":"Cosmetic Peptides","zh":"化妆品肽","es":"Péptidos cosméticos","pt":"Peptídeos cosméticos","ru":"Косметические пептиды","ar":"ببتيدات تجميلية"}', 'cosmetic-peptides', 1, 1),
('cat-antiaging', 'Anti-Aging & Longevity', '{"en":"Anti-Aging & Longevity","zh":"抗衰老与长寿","es":"Antienvejecimiento","pt":"Antienvelhecimento","ru":"Антивозрастные","ar":"مكافحة الشيخوخة"}', 'anti-aging-longevity', 2, 1),
('cat-glp1', 'GLP-1 & Metabolic', '{"en":"GLP-1 & Metabolic","zh":"GLP-1 与代谢","es":"GLP-1 y metabólico","pt":"GLP-1 e metabólico","ru":"GLP-1 и метаболизм","ar":"GLP-1 والتمثيل الغذائي"}', 'glp1-metabolic', 3, 1),
('cat-repair', 'Repair & Recovery', '{"en":"Repair & Recovery","zh":"修复与恢复","es":"Reparación y recuperación","pt":"Reparo e recuperação","ru":"Восстановление","ar":"الإصلاح والتعافي"}', 'repair-recovery', 4, 1),
('cat-gh', 'Growth Hormone Peptides', '{"en":"Growth Hormone Peptides","zh":"生长激素肽","es":"Péptidos de hormona de crecimiento","pt":"Peptídeos de hormônio","ru":"Пептиды гормона роста","ar":"ببتيدات هرمون النمو"}', 'growth-hormone-peptides', 5, 1),
('cat-cognitive', 'Cognitive & Neuro', '{"en":"Cognitive & Neuro","zh":"认知与神经","es":"Cognitivo y neuronal","pt":"Cognitivo e neural","ru":"Когнитивные и нейро","ar":"الإدراك والأعصاب"}', 'cognitive-neuro', 6, 1),
('cat-antioxidant', 'Antioxidants', '{"en":"Antioxidants","zh":"抗氧化剂","es":"Antioxidantes","pt":"Antioxidantes","ru":"Антиоксиданты","ar":"مضادات الأكسدة"}', 'antioxidants', 7, 1);

-- 示例商品（仅用于演示，正式内容请在商家后台替换）
INSERT INTO products (id, category_id, title, title_i18n, summary, summary_i18n, description, description_i18n, price_cents, currency, unit, stock, images, purity, cas, active, featured, sort) VALUES
('prod-copper', 'cat-cosmetic', 'Copper Tripeptide-1 (GHK-Cu)', '{"en":"Copper Tripeptide-1 (GHK-Cu)","zh":"铜肽 GHK-Cu","es":"Tripéptido de cobre","pt":"Tripeptídeo de cobre","ru":"Трипептид меди","ar":"ثلاثي ببتيد النحاس"}', 'Cosmetic peptide for formulation and ingredient sourcing.', '{"en":"Cosmetic peptide for formulation and ingredient sourcing.","zh":"用于化妆品配方与原料供应的多肽。"}', 'Copper Tripeptide-1 (GHK-Cu) is widely referenced in cosmetic formulation. Confirm purity, format, and available sizes before quotation.', '{"en":"Copper Tripeptide-1 (GHK-Cu) is widely referenced in cosmetic formulation. Confirm purity, format, and available sizes before quotation.","zh":"铜肽 GHK-Cu 常用于化妆品配方，下单前请确认纯度、剂型与可选规格。"}', 3900, 'USD', 'vial', 100, '[]', '98%', '49557-75-7', 1, 1, 1),
('prod-argireline', 'cat-cosmetic', 'Acetyl Hexapeptide-8', '{"en":"Acetyl Hexapeptide-8","zh":"乙酰六肽-8","es":"Acetil hexapéptido-8","pt":"Acetil hexapeptídeo-8","ru":"Ацетил гексапептид-8","ar":"أسيتيل هيكساببتيد-8"}', 'Cosmetic peptide for formulation and ingredient sourcing.', '{"en":"Cosmetic peptide for formulation and ingredient sourcing.","zh":"用于化妆品配方与原料供应的多肽。"}', 'Acetyl Hexapeptide-8 is referenced in cosmetic formulation. Specifications confirmed per batch.', '{"en":"Acetyl Hexapeptide-8 is referenced in cosmetic formulation. Specifications confirmed per batch.","zh":"乙酰六肽-8 常用于化妆品配方，规格按批次确认。"}', 4500, 'USD', 'vial', 80, '[]', '98%', '616204-22-9', 1, 0, 2),
('prod-glutathione', 'cat-antioxidant', 'L-Glutathione (Reduced)', '{"en":"L-Glutathione (Reduced)","zh":"还原型谷胱甘肽","es":"L-Glutationa","pt":"L-Glutationa","ru":"L-глутатион","ar":"الجلوتاثيون"}', 'Antioxidant peptide for ingredient discovery and sourcing.', '{"en":"Antioxidant peptide for ingredient discovery and sourcing.","zh":"用于原料发现与供应的抗氧化肽。"}', 'L-Glutathione (Reduced) is a common antioxidant ingredient. Availability confirmed case by case.', '{"en":"L-Glutathione (Reduced) is a common antioxidant ingredient. Availability confirmed case by case.","zh":"还原型谷胱甘肽是常见的抗氧化原料，供应按实际情况确认。"}', 2200, 'USD', 'box', 200, '[]', '99%', '70-18-8', 1, 1, 3),
('prod-palmitoyl', 'cat-cosmetic', 'Palmitoyl Pentapeptide-4', '{"en":"Palmitoyl Pentapeptide-4","zh":"棕榈酰五肽-4","es":"Palmitoil pentapéptido-4","pt":"Palmitoil pentapeptídeo-4","ru":"Пальмитоил пентапептид-4","ar":"بالميتويل بنتاببتيد-4"}', 'Cosmetic peptide for formulation and ingredient sourcing.', '{"en":"Cosmetic peptide for formulation and ingredient sourcing.","zh":"用于化妆品配方与原料供应的多肽。"}', 'Palmitoyl Pentapeptide-4 is referenced in cosmetic formulation. Specifications confirmed per batch.', '{"en":"Palmitoyl Pentapeptide-4 is referenced in cosmetic formulation. Specifications confirmed per batch.","zh":"棕榈酰五肽-4 常用于化妆品配方，规格按批次确认。"}', 4100, 'USD', 'vial', 60, '[]', '98%', '214047-00-4', 1, 0, 4);

-- 主页活动（照片可在商家后台"主页活动"中上传替换）
INSERT INTO activities (id, title, title_i18n, subtitle, subtitle_i18n, image, link, sort, active) VALUES
('act-1', 'Current Catalog', '{"en":"Current Catalog","zh":"最新产品目录","es":"Catálogo actual","pt":"Catálogo atual","ru":"Текущий каталог","ar":"الكتالوج الحالي"}', 'Browse the current catalog and confirm product details.', '{"en":"Browse the current catalog and confirm product details.","zh":"浏览最新目录并确认产品详情。"}', '', '#/products', 1, 1),
('act-2', 'Request a Quote', '{"en":"Request a Quote","zh":"立即询价","es":"Solicitar cotización","pt":"Solicitar cotação","ru":"Запросить цену","ar":"اطلب عرض سعر"}', 'Send product, quantity and documentation requirements.', '{"en":"Send product, quantity and documentation requirements.","zh":"发送产品、数量与文档需求。"}', '', '#/quote', 2, 1);

-- 支付通道（在商家后台"支付通道"中配置后启用）
INSERT INTO payment_channels (id, provider, name, enabled, config, sort) VALUES
('pay-stripe', 'stripe', 'Stripe', 0, '{}', 1),
('pay-paypal', 'paypal', 'PayPal', 0, '{}', 2),
('pay-bank', 'bank', 'Bank Transfer', 0, '{}', 3),
('pay-usdt', 'usdt', 'USDT (Crypto)', 0, '{}', 4);

-- 客服通道
INSERT INTO cs_channels (id, kind, name, value, enabled, sort) VALUES
('cs-whatsapp', 'whatsapp', 'WhatsApp', '', 1, 1),
('cs-telegram', 'telegram', 'Telegram', '', 1, 2),
('cs-email', 'email', 'Email', 'support@peptashop.com', 1, 3),
('cs-builtin', 'builtin', 'Online Chat', '', 1, 4);
