# ذيب البر

لعبة بر ثلاثية الأبعاد وية سيرفرها المباشر.

- `public/` ملفات اللعبة.
- `src/worker.js` السيرفر: يعرض الصفحة، و`/live` يوصل اللاعبين ببعض. ما يخزن شي.
- كل سيرفر بيه 4 لاعبين، ولحد 60 متصل بنفس الوقت.

كل تغيير ينرفع هنا على `main` يحدّث اللعبة وحده بعد ما تنربط بـ Cloudflare.

## مصادر مفتوحة
- جسم اللاعب وملابسه: موارد MakeHuman برخصة CC0.
- حركات المشي والركض: The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.
- Three.js برخصة MIT.
