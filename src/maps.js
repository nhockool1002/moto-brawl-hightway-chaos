// Map roster. V = rectilinear polygon (x east, z south); first edge is the start straight (heading north).
export const MAPS = [
  { id: 'hem', name: 'Hẻm Nhỏ', sub: 'Khu phố yên tĩnh', V: [[0,0],[0,-1600],[700,-1600],[700,-700],[1600,-700],[1600,0]], R: 50, laps: 6, diff: 1, theme: 'noon', cars: 0.55, rival: 0.89, police: 0.5, works: 1, ped: 16, dog: 0, mid: 0.04, seed: 11 },
  { weather: 'clear', id: 'cho', name: 'Vòng Chợ', sub: 'Buổi sáng đông vui', V: [[0,0],[0,-800],[-500,-800],[-500,-1300],[900,-1300],[900,-800],[400,-800],[400,0]], R: 45, laps: 7, diff: 1, theme: 'noon', cars: 0.7, rival: 0.91, police: 0.7, works: 1, ped: 9, dog: 22, mid: 0.06, seed: 23 },
  { id: 'chul', name: 'Ngã Ba Chữ L', sub: 'Phố vuông nhiều ngã rẽ', V: [[0,0],[0,-1200],[500,-1200],[500,-700],[900,-700],[900,-1400],[1500,-1400],[1500,-300],[1000,-300],[1000,0]], R: 48, laps: 5, diff: 2, theme: 'noon', cars: 0.8, rival: 0.93, police: 0.8, works: 2, ped: 12, dog: 18, mid: 0.08, seed: 37 },
  { weather: 'wind', id: 'tantam', name: 'Giờ Tan Tầm', sub: 'Hoàng hôn · kẹt xe', V: [[0,0],[0,-2200],[600,-2200],[600,0]], R: 55, laps: 7, diff: 2, theme: 'sunset', cars: 1.35, rival: 0.93, police: 0.8, works: 1, ped: 10, dog: 0, mid: 0.14, seed: 41 },
  { id: 'trungtam', name: 'Trung Tâm', sub: 'Vòng đua kinh điển', V: [[0,0],[0,-1500],[500,-1500],[500,-500],[1000,-500],[1000,-1500],[1500,-1500],[1500,0]], R: 48, laps: 5, diff: 3, theme: 'noon', cars: 1, rival: 0.96, police: 1, works: 2, ped: 11, dog: 20, mid: 0.1, seed: 2024 },
  { weather: 'cloudy', id: 'dailo', name: 'Đại Lộ', sub: 'Đường thẳng tốc độ cao', V: [[0,0],[0,-3000],[700,-3000],[700,0]], R: 60, laps: 5, diff: 3, theme: 'overcast', cars: 1.1, rival: 0.99, police: 1.2, works: 2, ped: 14, dog: 0, mid: 0.3, seed: 53 },
  { weather: 'drizzle', id: 'congtruong', name: 'Khu Công Trường', sub: 'Đường đang thi công', V: [[0,0],[0,-500],[400,-500],[400,-900],[800,-900],[800,-1300],[1200,-1300],[1200,-1700],[1800,-1700],[1800,0]], R: 45, laps: 5, diff: 3, theme: 'overcast', cars: 0.8, rival: 0.96, police: 0.8, works: 6, ped: 12, dog: 15, mid: 0.12, seed: 67 },
  { id: 'zigzag', name: 'Zíc Zắc', sub: 'Bậc thang liên hoàn', V: [[0,0],[0,-1800],[600,-1800],[600,-1300],[1100,-1300],[1100,-1800],[1700,-1800],[1700,-900],[1200,-900],[1200,-500],[1700,-500],[1700,0]], R: 46, laps: 4, diff: 4, theme: 'sunset', cars: 1, rival: 0.99, police: 1.2, works: 3, ped: 10, dog: 14, mid: 0.1, seed: 71 },
  { id: 'phodem', name: 'Phố Đêm', sub: 'Đèn đường · cảnh sát gắt', V: [[0,0],[0,-1200],[-500,-1200],[-500,-700],[-900,-700],[-900,-1400],[-1500,-1400],[-1500,-300],[-1000,-300],[-1000,0]], R: 48, laps: 5, diff: 4, theme: 'night', cars: 0.9, rival: 1.00, police: 1.6, works: 2, ped: 13, dog: 12, mid: 0.16, seed: 83 },
  { id: 'chuu', name: 'Chữ U', sub: 'Hai đường thẳng dài', V: [[0,0],[0,-1500],[-500,-1500],[-500,-500],[-1000,-500],[-1000,-1500],[-1500,-1500],[-1500,0]], R: 48, laps: 5, diff: 4, theme: 'noon', cars: 1.2, rival: 1.01, police: 1.3, works: 4, ped: 9, dog: 12, mid: 0.12, seed: 97 },
  { id: 'vanhdai', name: 'Vành Đai', sub: 'Vòng dài nhất · khó nhất', V: [[0,0],[0,-1600],[400,-1600],[400,-600],[800,-600],[800,-1600],[1200,-1600],[1200,-600],[1600,-600],[1600,-1600],[2000,-1600],[2000,0]], R: 50, laps: 3, diff: 5, theme: 'sunset', cars: 1.3, rival: 1.03, police: 1.6, works: 5, ped: 8, dog: 10, mid: 0.14, seed: 101 },
  { weather: 'heavy', id: 'demmua', name: 'Đêm Cuối', sub: 'Đêm · đông xe · công trường', V: [[0,0],[0,-1800],[-600,-1800],[-600,-1300],[-1100,-1300],[-1100,-1800],[-1700,-1800],[-1700,-900],[-1200,-900],[-1200,-500],[-1700,-500],[-1700,0]], R: 46, laps: 4, diff: 5, theme: 'night', cars: 1.25, rival: 1.03, police: 2, works: 5, ped: 8, dog: 9, mid: 0.2, seed: 113 },
  { id: 'dongque', name: 'Đồng Quê', sub: 'Ruộng lúa · đường làng', biome: 'rural', weather: 'clear', V: [[0,0],[0,-1700],[800,-1700],[800,-900],[1700,-900],[1700,0]], R: 60, laps: 6, diff: 1, theme: 'dawn', cars: 0.4, rival: 0.9, police: 0.4, works: 1, ped: 30, dog: 9, mid: 0, seed: 301 },
  { id: 'venbien', name: 'Ven Biển', sub: 'Đường biển lộng gió', biome: 'coast', weather: 'wind', V: [[0,0],[0,-2000],[700,-2000],[700,-1200],[1500,-1200],[1500,-400],[900,-400],[900,0]], R: 70, laps: 5, diff: 2, theme: 'noon', cars: 0.6, rival: 0.94, police: 0.7, works: 1, ped: 26, dog: 18, mid: 0, seed: 302 },
  { id: 'bienchieu', name: 'Biển Hoàng Hôn', sub: 'Làng chài · bãi cát', biome: [[0, 'coast'], [0.55, 'rural']], weather: 'cloudy', V: [[0,0],[0,-2200],[900,-2200],[900,-1200],[1800,-1200],[1800,0]], R: 65, laps: 5, diff: 3, theme: 'sunset', cars: 0.7, rival: 0.97, police: 0.9, works: 2, ped: 22, dog: 14, mid: 0, seed: 303 },
  { id: 'deomay', name: 'Đèo Mây', sub: 'Đèo quanh co · sương mù', biome: 'pass', weather: 'fog', V: [[0,0],[0,-900],[350,-900],[350,-1300],[750,-1300],[750,-900],[1150,-900],[1150,-1400],[1600,-1400],[1600,-500],[1250,-500],[1250,0]], R: 42, laps: 6, diff: 4, theme: 'overcast', cars: 0.45, rival: 0.98, police: 0.6, works: 2, ped: 0, dog: 30, mid: 0, seed: 304 },
  { id: 'phonui', name: 'Phố Núi', sub: 'Thị trấn dưới chân đèo', biome: [[0, 'city'], [0.3, 'pass'], [0.8, 'rural']], weather: 'drizzle', V: [[0,0],[0,-1200],[500,-1200],[500,-700],[900,-700],[900,-1400],[1500,-1400],[1500,-300],[1000,-300],[1000,0]], R: 46, laps: 5, diff: 4, theme: 'overcast', cars: 0.8, rival: 1.0, police: 1.1, works: 3, ped: 12, dog: 16, mid: 0.05, seed: 305 },
  { id: 'xuyenviet', name: 'Xuyên Việt', sub: 'Phố · biển · đèo · đồng quê', biome: [[0, 'city'], [0.22, 'coast'], [0.5, 'pass'], [0.76, 'rural']], weather: 'shower', V: [[0,0],[0,-1600],[400,-1600],[400,-600],[800,-600],[800,-1600],[1200,-1600],[1200,-600],[1600,-600],[1600,-1600],[2000,-1600],[2000,0]], R: 50, laps: 3, diff: 5, theme: 'noon', cars: 1, rival: 1.03, police: 1.4, works: 4, ped: 9, dog: 12, mid: 0.1, seed: 306 },
  { id: 'baobien', name: 'Bão Biển', sub: 'Mưa bão · sóng lớn', biome: [[0, 'coast'], [0.6, 'pass']], weather: 'storm', V: [[0,0],[0,-1800],[600,-1800],[600,-1300],[1100,-1300],[1100,-1800],[1700,-1800],[1700,-900],[1200,-900],[1200,-500],[1700,-500],[1700,0]], R: 48, laps: 4, diff: 5, theme: 'overcast', cars: 0.7, rival: 1.03, police: 1, works: 3, ped: 30, dog: 0, mid: 0, seed: 307 },
  { id: 'elephant', name: 'Elephant 🐘', sub: 'Thảo nguyên · rừng rậm · thú hoang', biome: 'rural', wild: true, open: true, weather: 'clear', V: [[0,0],[0,-1500],[300,-1500],[300,-400],[600,-400],[600,-1700],[900,-1700],[900,-900],[1150,-900],[1150,-300],[1400,-300],[1400,-1600],[1700,-1600],[1700,-1100],[1950,-1100],[1950,-1800],[2250,-1800],[2250,-500],[2500,-500],[2500,-1400],[2800,-1400],[2800,-250],[3100,-250],[3100,-1200],[3400,-1200],[3400,0]], R: 40, laps: 2, diff: 5, theme: 'noon', cars: 0.4, rival: 1.02, police: 0.3, works: 1, ped: 40, dog: 0, mid: 0, seed: 777 },
  { id: 'nordic', name: 'Bắc Âu ❄', sub: 'Đèo tuyết · rừng thông · vịnh băng', biome: [[0, 'pass'], [0.36, 'coast'], [0.56, 'pass']], nordic: true, open: true, weather: 'snow', V: [[0,0],[0,-1400],[350,-1400],[350,-500],[700,-500],[700,-1700],[1100,-1700],[1100,-1100],[1500,-1100],[1500,-1900],[2000,-1900],[2000,-700],[1650,-700],[1650,-250],[2300,-250],[2300,0]], R: 42, laps: 3, diff: 5, theme: 'overcast', cars: 0.4, rival: 1.02, police: 0.5, works: 1, ped: 0, dog: 0, mid: 0, seed: 913 },
  { id: 'redcanyon', name: 'Hẻm Núi Đỏ 🏜', sub: 'Sa mạc · vách đá đỏ · đường thẳng dài', biome: 'pass', desert: true, open: true, weather: 'clear', V: [[0,0],[0,-2200],[500,-2200],[500,-900],[1100,-900],[1100,-2400],[1800,-2400],[1800,-1300],[2400,-1300],[2400,0]], R: 60, laps: 3, diff: 4, theme: 'canyon', cars: 0.5, rival: 1.02, police: 0.8, works: 1, ped: 0, dog: 0, mid: 0, seed: 921 },
  { id: 'neonring', name: 'Vành Đai Neon 🌃', sub: 'Đêm · cao tốc ven biển · phố sáng đèn', biome: [[0, 'city'], [0.4, 'coast'], [0.7, 'city']], neon: true, open: true, weather: 'clear', V: [[0,0],[0,-1500],[600,-1500],[600,-800],[1200,-800],[1200,-1900],[2100,-1900],[2100,-600],[1500,-600],[1500,0]], R: 55, laps: 3, diff: 4, theme: 'neon', cars: 0.9, rival: 1.02, police: 1.2, works: 2, ped: 10, dog: 0, mid: 0.05, seed: 933 },
];
export const WEAPONS = [
  { id: 'fist', name: 'Tay không', desc: 'Đấm nhanh, tầm ngắn', price: 0, dmg: 1, reach: 2.25, cd: 0.34, all: false },
  { id: 'bat', name: 'Gậy bóng chày', desc: 'Sát thương ×2', price: 500, dmg: 2, reach: 2.7, cd: 0.42, all: false },
  { id: 'chain', name: 'Xích sắt', desc: 'Tầm xa, quật cả hai bên', price: 1200, dmg: 2, reach: 3.4, cd: 0.52, all: true },
  { id: 'baton', name: 'Dùi cui điện', desc: 'Hạ gục trong một đòn', price: 2200, dmg: 3, reach: 2.6, cd: 0.46, all: false },
];
// Levels 1-3 give the full step each; levels 4-6 give half a step each.
export const UPGRADES = [
  { id: 'armor', name: 'Khung gia cố', desc: 'Tăng độ bền xe, va chạm ít hỏng hơn', prices: [500, 1200, 2400, 4000, 6000, 9000], max: 6 },
  { id: 'engine', name: 'Độ máy', desc: 'Tăng tốc độ tối đa', prices: [700, 1600, 3000, 5000, 7500, 11000], max: 6 },
  { id: 'cc', name: 'Dung tích xi lanh', desc: 'Xoáy nòng lên phân khối lớn hơn: tăng tốc độ tối đa và độ bốc', prices: [800, 1800, 3200, 5200, 8000, 12000], max: 6 },
  { id: 'tires', name: 'Lốp bám đường', desc: 'Ôm cua chắc hơn, bẻ lái nhanh hơn', prices: [500, 1200, 2400, 4000, 6000, 9000], max: 6 },
  { id: 'nitro', name: 'Bình Nitro', desc: 'Phun lâu hơn và nạp lại nhanh hơn', prices: [600, 1400, 2600, 4200, 6500, 9500], max: 6 },
];
// Race support: gear is bought once and always on; supplies are used up, one of each kind per race, automatically.
export const GEAR = [
  { id: 'rain', ic: '☔', name: 'Lốp đi mưa', desc: 'Bám đường hơn hẳn khi trời mưa, sương ướt', price: 900 },
  { id: 'led', ic: '☀', name: 'Đèn pha LED', desc: 'Đèn pha sáng và rọi xa hơn vào ban đêm', price: 700 },
  { id: 'radar', ic: '◎', name: 'Máy dò cảnh sát', desc: 'Cảnh sát bỏ cuộc sớm hơn 30%', price: 1100 },
  { id: 'guard', ic: '▣', name: 'Giáp bảo hộ', desc: 'Giảm 20% hư hỏng ở mọi va chạm', price: 1200 },
  { id: 'tank', ic: '⛽', name: 'Bình xăng lớn', desc: 'Chế độ phượt: tốn ít xăng hơn 35%', price: 900 },
  { id: 'sponsor', ic: '★', name: 'Hợp đồng tài trợ', desc: '+25% coin thưởng mỗi cuộc đua', price: 2500 },
];
export const SUPPLIES = [
  { id: 'kit', ic: '✚', name: 'Bộ sửa xe nhanh', desc: 'Khi xe hỏng dưới 25%, tự hồi 50% độ bền', price: 250 },
  { id: 'nos', ic: '⚡', name: 'Bình nitro phụ', desc: 'Khi cạn nitro, tự nạp đầy lại một lần', price: 200 },
  { id: 'shield', ic: '◈', name: 'Khiên chống té', desc: 'Cứu bạn khỏi cú té đầu tiên trong cuộc đua', price: 300 },
  { id: 'sayain', ic: '✦', name: 'Sayain', desc: 'Bấm V / F hoặc nút ✦: hào quang bùng nổ, vượt 400 km/h trong 10 giây · mỗi lần bấm tốn 1 cái, dùng bao nhiêu lần tuỳ số đang có', price: 1200, manual: true },
  { id: 'vientanghinh', ic: '💊', name: 'Viên nhộng tàng hình', desc: 'Bấm G hoặc nút 💊: tàng hình 15 giây, đi xuyên mọi xe và vật cản, cảnh sát mất dấu, bất tử · chỉ nhận qua sự kiện, không bán', price: 0, manual: true, gift: true },
  { id: 'dash', ic: '»', name: 'Siêu tốc', desc: 'Khi đang chạy bộ nhặt xe, bấm SHIFT / nút Nitro: lướt một đoạn dài như tia chớp, xuyên qua xe cộ · mỗi lần tốn 1 cái, hồi 3 giây', price: 400, manual: true },
  { id: 'snack', ic: '♨', name: 'Cơm hộp mang theo', desc: 'Chế độ phượt: khi kiệt sức, tự hồi đầy thể lực', price: 150 },
];
// Riders the player can buy and ride as. Every one shares the same skeleton, so each is seated by its own bone lengths.
export const CHARS = [
  { id: 'marine', name: 'Lính không gian', price: 0 }, { id: 'mannequin', name: 'Ma-nơ-canh', price: 600 }, { id: 'santa', name: 'Ông già Noel', price: 1200 }, { id: 'santa2', name: 'Ông già Noel xưởng quà', price: 1400 },
  { id: 'soldier', name: 'Lính viễn tưởng', price: 1500 }, { id: 'rogue', name: 'Đạo tặc trùm mũ', price: 1500 }, { id: 'skeleton', name: 'Chiến binh xương', price: 1600 }, { id: 'plague', name: 'Bác sĩ dịch hạch', price: 1700 },
  { id: 'knight', name: 'Hiệp sĩ giáp sắt', price: 1800 }, { id: 'astro', name: 'Phi hành gia', price: 1800 }, { id: 'ninja', name: 'Ninja', price: 2000 }, { id: 'vampire', name: 'Ma cà rồng', price: 2000 },
  { id: 'cyborg', name: 'Người máy', price: 2200 }, { id: 'barbarian', name: 'Chiến binh man di', price: 2200 }, { id: 'troll', name: 'Quỷ khổng lồ', price: 2600 }, { id: 'samurai', name: 'Samurai', price: 2800 }, { id: 'dragon', name: 'Long nhân', price: 3000 },
];
// rider suit colours; 'stock' keeps the character's own colours
export const SUITS = [{ id: 'stock', name: 'Màu gốc', hex: 0xd8d4c8, price: 0 }, { id: 'red', name: 'Đỏ', hex: 0xc8161d, price: 150 }, { id: 'blue', name: 'Xanh dương', hex: 0x1d57b8, price: 150 }, { id: 'green', name: 'Xanh lá', hex: 0x1f8a4c, price: 150 }, { id: 'yellow', name: 'Vàng', hex: 0xf2c230, price: 150 }, { id: 'orange', name: 'Cam', hex: 0xe07a12, price: 150 }, { id: 'purple', name: 'Tím', hex: 0x6a2c91, price: 150 }, { id: 'cyan', name: 'Xanh ngọc', hex: 0x18b6c9, price: 150 }, { id: 'pink', name: 'Hồng', hex: 0xd94a8c, price: 150 }, { id: 'black', name: 'Đen', hex: 0x2a2a30, price: 200 }];
export const PAINTS = [
  { id: 'red', name: 'Đỏ đua', hex: 0xc8161d, price: 0 }, { id: 'blue', name: 'Xanh dương', hex: 0x1d57b8, price: 200 }, { id: 'green', name: 'Xanh lá', hex: 0x1f8a4c, price: 200 },
  { id: 'yellow', name: 'Vàng', hex: 0xf2c230, price: 200 }, { id: 'orange', name: 'Cam', hex: 0xe07a12, price: 200 }, { id: 'purple', name: 'Tím', hex: 0x6a2c91, price: 200 },
  { id: 'cyan', name: 'Xanh ngọc', hex: 0x18b6c9, price: 200 }, { id: 'pink', name: 'Hồng', hex: 0xd94a8c, price: 200 }, { id: 'white', name: 'Trắng', hex: 0xf2f0ea, price: 300 }, { id: 'black', name: 'Đen nhám', hex: 0x1c1c20, price: 300 },
];

// Time of day: lighting theme + how busy the roads are.
export const TIMES = [
  { id: 'auto', name: 'Theo map' }, { id: 'dawn', name: 'Sáng sớm', theme: 'dawn', cars: 0.5 }, { id: 'noon', name: 'Buổi trưa', theme: 'noon', cars: 1 },
  { id: 'rush', name: 'Tan tầm', theme: 'sunset', cars: 1.55 }, { id: 'night', name: 'Đêm khuya', theme: 'night', cars: 0.4 },
];
export const THEME_CARS = { dawn: 0.55, noon: 1, overcast: 1, sunset: 1.45, night: 0.45 };
// rain 0..1, fog = visibility factor (1 = clear), dark = light lost to cloud, wind in m/s of side push, grip = tyre grip factor
export const WEATHERS = [
  { id: 'auto', name: 'Theo map' },
  { id: 'clear', name: 'Trời quang', rain: 0, fog: 1, dark: 0, cloud: 0.36, wind: 0.3, grip: 1 },
  { id: 'cloudy', name: 'Nhiều mây', rain: 0, fog: 0.85, dark: 0.3, cloud: 0.8, wind: 0.6, grip: 1 },
  { id: 'wind', name: 'Gió lớn', rain: 0, fog: 0.9, dark: 0.12, cloud: 0.5, wind: 2.6, grip: 1 },
  { id: 'fog', name: 'Sương mù', rain: 0, fog: 0.2, dark: 0.25, cloud: 0.6, wind: 0.1, grip: 0.95 },
  { id: 'drizzle', name: 'Mưa phùn', rain: 0.18, fog: 0.5, dark: 0.35, cloud: 0.9, wind: 0.5, grip: 0.9 },
  { id: 'shower', name: 'Mưa rào', rain: 0.6, fog: 0.6, dark: 0.4, cloud: 0.85, wind: 1.0, grip: 0.82, gusty: true },
  { id: 'heavy', name: 'Mưa tầm tã', rain: 1, fog: 0.36, dark: 0.55, cloud: 1, wind: 1.2, grip: 0.74 },
  { id: 'storm', name: 'Bão', rain: 1, fog: 0.3, dark: 0.68, cloud: 1, wind: 3.4, grip: 0.7, storm: true },
  { id: 'snow', name: 'Tuyết rơi', rain: 0, fog: 0.4, dark: 0.22, cloud: 0.95, wind: 0.6, grip: 0.7, snow: 1 },
];
// v: top speed change (m/s), hp: durability change, steer: steering response, rough: extra grip off the city streets and in the wet
export const BIKES = [
  { id: 'm_moped', name: 'Xe máy 50', desc: 'Xe khởi đầu của mọi tay đua: luồn lách cực giỏi, tốc độ thấp nhất', price: 0, v: -6, hp: -5, steer: 1.28, rough: 0.02 },
  { id: 'glb', name: 'Mô tô 3D đen', desc: 'Mô tô đen: cân bằng giữa tốc độ, độ bền và độ lái', price: 0, v: 0, hp: 0, steer: 1, rough: 0 },
  { id: 'glb2', name: 'Siêu mô tô 3D', desc: 'Siêu mô tô đỏ: cân bằng giữa tốc độ, độ bền và độ lái', price: 0, v: 0, hp: 0, steer: 1, rough: 0 },
  { id: 'm_kx', name: 'Cào cào mini 85', desc: 'Nhẹ và lì: bám đường xấu tốt nhất, bẻ lái gắt', price: 2000, v: -3.2, hp: 10, steer: 1.22, rough: 0.16 },
  { id: 'm_ebike', name: 'Cào cào điện Ve Sầu', desc: 'Xe điện địa hình: êm, lanh, mạnh trên đèo và trời mưa', price: 2200, v: -3, hp: 5, steer: 1.2, rough: 0.12 },
  { id: 'm_moto', name: 'Mô tô cổ điển', desc: 'Đầm và bền, chạy đường dài thoải mái', price: 2400, v: -0.8, hp: 25, steer: 0.98, rough: 0.04 },
  { id: 'm_sport1', name: 'Sport Tia Chớp', desc: 'Sport cỡ trung: nhanh, vào cua ngọt', price: 3200, v: 0.8, hp: 0, steer: 1.04, rough: 0 },
  { id: 'm_sport2', name: 'Siêu Sport Hắc Long', desc: 'Nhanh nhất cửa hàng trên đường nhựa khô', price: 4500, v: 1.5, hp: 5, steer: 1, rough: 0 },
  { id: 'm_r15', name: 'Sport R150', desc: 'Sport nhỏ gọn: lanh trong phố, chỉ dùng màu gốc', price: 3800, v: 0.4, hp: 0, steer: 1.08, rough: 0, noPaint: true },
  { id: 'm_r6', name: 'Sport R600', desc: 'Siêu sport 600 phân khối: rất nhanh, chỉ dùng màu gốc', price: 6000, v: 2.5, hp: 5, steer: 1.02, rough: 0, noPaint: true },
  { id: 'm_sr', name: 'Sport SR1000', desc: 'Siêu mô tô 1000 phân khối: 500 km/h khi chưa độ, chỉ dùng màu gốc', price: 50000000, v: 500 / 3.6 - 58, hp: 9, steer: 1.0, rough: 0, noPaint: true },
  { id: 'm_ex', name: 'Côn tay EX 150', desc: 'Huyền thoại đường phố: 310 km/h khi chưa độ, chỉ dùng màu gốc', price: 99999999, v: 310 / 3.6 - 58, hp: 10, steer: 1.1, rough: 0.02, noPaint: true },
];
// Invented rider names for the field, and the bosses that close each career tier.
export const RIDERS = ['Tư Lì', 'Bảy Bụi', 'Hùng Sẹo', 'Mai Tốc Độ', 'Tèo Xích', 'Long Gió', 'Út Nitro', 'Sáu Phanh', 'Kha Lốp', 'Vy Bão', 'Đạt Côn', 'Nam Khói', 'Phúc Cua', 'Lâm Sắt', 'Thảo Ga', 'Bình Bốc', 'Quân Lì', 'Hạnh Xoáy', 'Tín Đề', 'Khoa Rồ', 'My Lướt', 'Dũng Búa', 'Trí Né', 'Nhân Cháy', 'Yến Chớp', 'Hòa Đinh', 'Lộc Trớn', 'Ngân Sấm', 'Thịnh Ốc'];
export const KINDS = [['hung', 'hung hăng'], ['clean', 'chạy sạch'], ['sneak', 'đánh lén'], ['grudge', 'thù dai']];
export const BOSSES = ['Ba Sấm Sét', 'Chị Hai Lửa', 'Ông Trùm Xa Lộ', 'Bóng Ma Đèo', 'Vua Đường Đêm'];
// Touring: Ho Chi Minh City to Da Lat along QL1A / QL20. Waypoints are approximate real coordinates [name, lat, lon, terrain from here, bend amplitude, landmark?],
// so the road heads the way the real one does and the passes sit where they really are. It is cut into stages at the main towns.
const RT = [
  ['TP. HỒ CHÍ MINH', 10.848, 106.772, 'city', 12, 1], ['SUỐI TIÊN', 10.868, 106.802, 'rural', 16, 1], ['CẦU ĐỒNG NAI', 10.905, 106.835, 'rural', 14, 1], ['BIÊN HÒA', 10.945, 106.855, 'city', 12, 2],
  ['HỐ NAI', 10.958, 106.905, 'rural', 20, 1], ['TRẢNG BOM', 10.953, 107.005, 'rural', 24, 1], ['NGÃ TƯ DẦU GIÂY', 10.940, 107.140, 'rural', 22, 2],
  ['GIA KIỆM', 11.030, 107.175, 'rural', 28, 1], ['CẦU LA NGÀ', 11.150, 107.270, 'rural', 30, 1], ['ĐỊNH QUÁN', 11.195, 107.345, 'rural', 26, 2],
  ['TÂN PHÚ', 11.270, 107.430, 'rural', 30, 1], ['PHƯƠNG LÂM', 11.310, 107.470, 'rural', 32, 1], ['ĐÈO CHUỐI', 11.350, 107.515, 'pass', 40, 1], ['MADAGUI', 11.385, 107.545, 'rural', 26, 2],
  ['ĐẠ HUOAI', 11.420, 107.640, 'rural', 32, 1], ['CHÂN ĐÈO BẢO LỘC', 11.455, 107.700, 'pass', 44, 1], ['ĐỈNH ĐÈO BẢO LỘC', 11.500, 107.745, 'pass', 40, 1], ['TP. BẢO LỘC', 11.548, 107.807, 'city', 14, 2],
  ['LỘC AN', 11.545, 107.900, 'rural', 30, 1], ['HÒA NINH', 11.560, 107.990, 'rural', 32, 1], ['DI LINH', 11.580, 108.075, 'rural', 24, 2],
  ['GIA HIỆP', 11.600, 108.170, 'rural', 32, 1], ['NINH GIA', 11.630, 108.280, 'rural', 30, 1], ['ĐỨC TRỌNG', 11.735, 108.375, 'rural', 22, 2],
  ['FI NÔM', 11.775, 108.415, 'rural', 28, 1], ['CHÂN ĐÈO PRENN', 11.830, 108.455, 'pass', 42, 1], ['ĐÈO PRENN', 11.885, 108.465, 'pass', 40, 1], ['TP. ĐÀ LẠT', 11.940, 108.438, 'city', 12, 2],
];
const MX = 109100 * 1.2, MZ = 110600 * 1.2; // metres per degree at ~11.4 N, stretched 1.2x so town-to-town distances match the real road rather than the straight line
// A second trip: Da Lat down to Nha Trang over the Khanh Le pass (QL27C), again from approximate real coordinates.
const RT2 = [
  ['TP. ĐÀ LẠT', 11.940, 108.438, 'city', 12, 1], ['THÁI PHIÊN', 11.970, 108.480, 'rural', 26, 1], ['LẠC DƯƠNG', 12.010, 108.530, 'rural', 30, 1], ['ĐẠ SAR', 12.060, 108.590, 'rural', 30, 2],
  ['ĐẠ CHAIS', 12.120, 108.650, 'pass', 40, 1], ['ĐỈNH HÒN GIAO', 12.190, 108.715, 'pass', 44, 2], ['ĐÈO KHÁNH LÊ', 12.230, 108.790, 'pass', 44, 1], ['KHÁNH VĨNH', 12.280, 108.900, 'rural', 28, 2],
  ['DIÊN KHÁNH', 12.260, 109.100, 'rural', 24, 1], ['CẦU XÓM BÓNG', 12.265, 109.185, 'coast', 16, 1], ['TP. NHA TRANG', 12.240, 109.196, 'city', 12, 2],
];
export const ROUTES = { dalat: { name: 'TP.HCM → Đà Lạt', km: 305, rt: RT, themes: ['dawn', 'noon', 'noon', 'noon', 'overcast', 'noon', 'sunset', 'sunset'], wx: ['clear', 'clear', 'cloudy', 'shower', 'fog', 'drizzle', 'clear', 'fog'] }, nhatrang: { name: 'Đà Lạt → Nha Trang', km: 135, rt: RT2, themes: ['dawn', 'overcast', 'noon', 'sunset'], wx: ['fog', 'drizzle', 'cloudy', 'clear'] } };
// places worth stopping at for a photo
const SIGHTS = new Set(['CẦU LA NGÀ', 'ĐỊNH QUÁN', 'ĐÈO CHUỐI', 'ĐỈNH ĐÈO BẢO LỘC', 'DI LINH', 'ĐÈO PRENN', 'LẠC DƯƠNG', 'ĐỈNH HÒN GIAO', 'ĐÈO KHÁNH LÊ', 'CẦU XÓM BÓNG']);
export let ROUTE = [], TOUR_KM = 305, TOUR_STAGES = 1, ROUTE_ID = 'dalat';
let SEGL = [], ROUTE_L = 1, ST_THEME = [], ST_WX = [], stageCache = [];
export function setRoute(id) {
  const R = ROUTES[id] || ROUTES.dalat, rt = R.rt; ROUTE_ID = ROUTES[id] ? id : 'dalat';
  ROUTE = rt.map((r) => ({ name: r[0], lat: r[1], lon: r[2], x: (r[2] - rt[0][2]) * MX, z: -(r[1] - rt[0][1]) * MZ, bio: r[3], amp: r[4], stageEnd: r[5] === 2 }));
  SEGL = ROUTE.map((p, i) => (i ? Math.hypot(p.x - ROUTE[i - 1].x, p.z - ROUTE[i - 1].z) : 0)); ROUTE_L = SEGL.reduce((a, b) => a + b, 0);
  TOUR_KM = R.km; ST_THEME = R.themes; ST_WX = R.wx; stageCache = []; TOUR_STAGES = ROUTE.filter((p) => p.stageEnd).length;
}
setRoute('dalat');
// keep roadside stops at least 600 m apart so two buildings never share a plot
function spread(stops) { stops.sort((a, b) => a[0] - b[0]); return stops; }
export function tourStage(k) {
  k = Math.max(0, Math.min(TOUR_STAGES - 1, k | 0)); if (stageCache[k]) return stageCache[k];
  let i0 = 0, n = 0; for (let i = 1; i < ROUTE.length; i++) if (ROUTE[i].stageEnd) { if (n === k) { var i1 = i; break; } n++; i0 = i; }
  const P = ROUTE.slice(i0, i1 + 1), o = P[0], lens = P.map((p, i) => (i ? SEGL[i0 + i] : 0)), L = lens.reduce((a, b) => a + b, 0);
  let acc = 0; const frac = lens.map((l) => (acc += l) / L);
  // a short straight lead-in and run-out along the first / last heading keeps both ends tidy
  const path = P.map((p) => [p.x - o.x, p.z - o.z, p.amp]);
  const biome = [], towns = [];
  P.forEach((p, i) => { if (i < P.length - 1 && (!biome.length || biome[biome.length - 1][1] !== p.bio)) biome.push([i ? frac[i] - 0.012 : 0, p.bio]); towns.push([i ? Math.min(0.985, frac[i]) : 0.002, p.name]); });
  if (P[P.length - 1].bio === 'city') biome.push([1 - Math.min(0.2, 3200 / L), 'city']); // the stage ends inside the town it is named after
  if (o.bio !== 'city' && k > 0 && ROUTE[i0].stageEnd) biome[0] = [0, biome[0][1]];
  const stops = [], nf = Math.max(1, Math.round(L / 21000));
  for (let j = 0; j < nf; j++) { stops.push([(j + 0.62) / nf * 0.94 + 0.02, 'fuel']); stops.push([(j + 0.28) / nf * 0.94 + 0.02, 'food']); }
  const gap = 600 / L;
  stops.push([0.955, 'rest', P[P.length - 1].name]); // a guesthouse as you roll into the town that ends the stage
  P.forEach((p, i) => { if (i && i < P.length - 1 && SIGHTS.has(p.name)) { let f = Math.min(0.92, frac[i] + 0.006); for (let n = 0; n < 8 && stops.some((q) => Math.abs(q[0] - f) < gap); n++) f -= gap; if (f > 0.03) stops.push([f, 'photo', p.name]); } });
  const before = SEGL.slice(0, i0 + 1).reduce((a, b) => a + b, 0);
  const passy = P.some((p) => p.bio === 'pass');
  return (stageCache[k] = {
    id: 'phuot', key: 'phuot' + ROUTE_ID + k, route: ROUTE_ID, mode: 'tour', stage: k, name: `Chặng ${k + 1}/${TOUR_STAGES}`, sub: `${o.name} → ${P[P.length - 1].name}`, from: o.name, to: P[P.length - 1].name,
    km0: Math.round(TOUR_KM * before / ROUTE_L), km1: Math.round(TOUR_KM * (before + L) / ROUTE_L),
    path, wig: [1, passy ? 300 : 360], biome, towns, stops: spread(stops), laps: 1, diff: passy ? 4 : 3, theme: ST_THEME[k % ST_THEME.length], weather: ST_WX[k % ST_WX.length],
    cars: k === 0 ? 1.1 : passy ? 0.6 : 0.8, rival: 0.9, police: k === 0 ? 0.9 : 0.5, works: passy ? 0.5 : 0.7, ped: k === 0 ? 14 : 26, dog: 26, mid: 0.08, seed: 2020 + k,
  });
}
// How winding each circuit is: [sideways amplitude, wavelength] of the S-curves laid over its straights.
for (const m of MAPS) if (!m.wig) { const b = Array.isArray(m.biome) ? 'mix' : m.biome || 'city'; m.wig = b === 'pass' ? [36, 290] : b === 'coast' ? [32, 400] : b === 'rural' ? [28, 370] : b === 'mix' ? [32, 330] : [20 + m.diff * 4, 330, true]; }
// Everyday two-wheelers per biome: how many relative to the base pool, and the mix of [kind, weight].
export const MOVERS = {
  city: { dens: 1, mix: [['hailA', 3], ['hailA2', 2.5], ['hailB', 2.5], ['hailB2', 2], ['ship', 3], ['food', 3], ['kid', 1.6]] },
  rural: { dens: 0.55, mix: [['kid', 4], ['ship', 2], ['hailA', 1], ['hailA2', 1], ['hailB', 0.6], ['food', 0.6]] },
  coast: { dens: 0.6, mix: [['hailA2', 2], ['hailB2', 2], ['hailA', 1], ['hailB', 1], ['food', 2], ['ship', 1.5], ['kid', 2]] },
  pass: { dens: 0.22, mix: [['ship', 4], ['hailA', 1], ['hailB', 1]] },
};
// Speedometer faces. The first is free.
export const DASHES = [
  { id: 'gp', name: 'GP Digital', price: 0 }, { id: 'analog', name: 'Kim cổ điển', price: 300 }, { id: 'lcd', name: 'LCD hổ phách', price: 400 },
  { id: 'neon', name: 'Neon', price: 600 }, { id: 'carbon', name: 'Carbon đôi', price: 800 }, { id: 'mini', name: 'Tối giản', price: 200 },
];
// Tournaments: a run of races scored on points; the final table decides the medal.
export const CUPS = [
  { id: 'dong', name: 'Cúp Tân Binh', maps: ['hem', 'cho', 'dongque'], prize: 600 },
  { id: 'bac', name: 'Cúp Đường Trường', maps: ['chul', 'tantam', 'venbien', 'trungtam'], prize: 1200 },
  { id: 'vang', name: 'Cúp Vô Địch', maps: ['zigzag', 'deomay', 'phodem', 'vanhdai', 'baobien'], prize: 2500 },
];
export const CUP_PTS = [15, 12, 10, 8, 6, 5, 4, 3, 2, 1];
