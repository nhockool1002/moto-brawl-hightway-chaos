// Thêm / thay ảnh thẻ cửa hàng.  node thumb.mjs <key> <ảnh.png|jpg|webp>   key: b_<id xe> hoặc c_<id nhân vật>
// Ảnh được cắt về 360x214 webp và nhúng vào dist/th.js (artifact chỉ cho phép ảnh dạng data:).
import sharp from 'sharp'; import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const [key, img] = process.argv.slice(2); if (!/^[bc]_[a-z0-9_]+$/.test(key || '') || !img) { console.error('node thumb.mjs <b_id|c_id> <image>'); process.exit(1); }
const f = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../dist/th.js');
const s = fs.readFileSync(f, 'utf8'), a = s.indexOf('{'), b = s.lastIndexOf('}'), T = JSON.parse(s.slice(a, b + 1));
const buf = await sharp(img).resize(360, 214, { fit: 'cover' }).webp({ quality: 72 }).toBuffer();
T[key] = 'data:image/webp;base64,' + buf.toString('base64');
fs.writeFileSync(f, s.slice(0, a) + JSON.stringify(T) + s.slice(b + 1)); console.log(key, (buf.length / 1024).toFixed(1) + ' KB', Object.keys(T).length + ' ảnh');
