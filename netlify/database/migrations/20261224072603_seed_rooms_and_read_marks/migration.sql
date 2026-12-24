-- The rooms used to live in the code. Their ids stay the same, so messages, rentals and looks keep their rooms.
INSERT INTO "rooms" ("id", "name", "category", "hint", "aliases", "flag", "vip_only", "position") VALUES
	('general', 'الغرفة العامة', 'public', 'للجميع، بلا موضوع محدد', '', null, false, 10),
	('vip', 'صالة VIP', 'public', 'لرتبة VIP والألقاب والإدارة', 'في اي بي مميز', null, true, 20),
	('youth', 'الشباب', 'public', 'دراسة وعمل ورياضة', '', null, false, 30),
	('music', 'الموسيقى', 'public', 'طرب وأغانٍ جديدة', 'اغاني music', null, false, 40),
	('games', 'الألعاب', 'public', 'منافسات وفرق لعب', 'قيمز games', null, false, 50),
	('sa', 'السعودية', 'arab', 'أهل المملكة', 'saudi الرياض جدة', 'sa', false, 60),
	('eg', 'مصر', 'arab', 'أهل مصر', 'egypt القاهرة', 'eg', false, 70),
	('iq', 'العراق', 'arab', 'أهل العراق', 'iraq بغداد', 'iq', false, 80),
	('sy', 'سوريا', 'arab', 'أهل سوريا', 'syria سورية دمشق', 'sy', false, 90),
	('lb', 'لبنان', 'arab', 'أهل لبنان', 'lebanon بيروت', 'lb', false, 100),
	('jo', 'الأردن', 'arab', 'أهل الأردن', 'jordan عمان', 'jo', false, 110),
	('ma', 'المغرب', 'arab', 'أهل المغرب', 'morocco الرباط', 'ma', false, 120),
	('dz', 'الجزائر', 'arab', 'أهل الجزائر', 'algeria', 'dz', false, 130),
	('tn', 'تونس', 'arab', 'أهل تونس', 'tunisia', 'tn', false, 140),
	('ae', 'الإمارات', 'arab', 'أهل الإمارات', 'uae emirates دبي ابوظبي', 'ae', false, 150),
	('kw', 'الكويت', 'arab', 'أهل الكويت', 'kuwait', 'kw', false, 160),
	('qa', 'قطر', 'arab', 'أهل قطر', 'qatar الدوحة', 'qa', false, 170),
	('bh', 'البحرين', 'arab', 'أهل البحرين', 'bahrain المنامة', 'bh', false, 180),
	('om', 'عُمان', 'arab', 'أهل عُمان', 'oman مسقط', 'om', false, 190),
	('ye', 'اليمن', 'arab', 'أهل اليمن', 'yemen صنعاء عدن', 'ye', false, 200),
	('ps', 'فلسطين', 'arab', 'أهل فلسطين', 'palestine القدس غزة', 'ps', false, 210),
	('ly', 'ليبيا', 'arab', 'أهل ليبيا', 'libya طرابلس', 'ly', false, 220),
	('sd', 'السودان', 'arab', 'أهل السودان', 'sudan الخرطوم', 'sd', false, 230),
	('world', 'دولية / أوروبا', 'world', 'العرب في المهجر والعالم', 'europe world اوربا المهجر', null, false, 240)
ON CONFLICT DO NOTHING;
--> statement-breakpoint
-- Open conversations with nothing unread have been read up to their last message.
UPDATE "threads" SET "read_at" = "last_at" WHERE "unread" = 0 AND "state" = 'open' AND NOT "closed";
