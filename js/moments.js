// 一个时刻一条，按时间先后排。网页上点“编辑”改的字也存回这里，所以格式由 tools/serve.py 写。
// date 知道多少写多少；draw 是 js/draw.js 里画的，photo 是 photos/ 里的照片，fx 是点一下的特效。
const SITE = {"title": "Distilling\nTerra...", "foot": "这是一行小字，有用的"};
const MOMENTS = [
  {"id": "sun", "date": "2026.06.02", "draw": "sun", "where": "地球Online不给我看", "title": "在飞机上睡大觉", "text": "从洛杉矶到檀香山，\n续杯四十二个小时。"},
  {"id": "roofs", "date": "2026.09.14", "photo": "roofs", "fx": "birds", "where": "Valencia", "title": "给一条缝留个街", "text": "屋顶挤在一起"},
  {"id": "arch", "date": "2026.09.14", "photo": "arch", "fx": "notes", "where": "Valencia", "title": "吹了一些很有氛围的曲子", "text": "人骑车去，\n音乐随墙来"},
  {"id": "alley", "date": "2026.09.14", "photo": "alley", "fx": "plane", "where": "Valencia", "title": "只是两排阳台", "text": "好看，没有文案"},
  {"id": "street", "date": "2026.09.14", "photo": "street", "fx": "windows", "where": "Valencia", "title": "钟楼为什么要挡路", "text": "把晚霞截断了"},
  {"id": "paris", "date": "2026.09.20", "photo": "paris", "fx": "tower", "where": "巴黎", "title": "前方五道减速带", "text": "我真的不是减速带"},
  {"id": "away", "date": "2026.12.31", "draw": "earth", "where": "2026完蛋了", "title": "根本没有这样的年底", "text": "新年快乐，虽然还没。"}
];
