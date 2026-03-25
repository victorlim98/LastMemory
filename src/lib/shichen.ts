export type Shichen = {
  name: string;
  pinyin: string;
  startHour: number;
  endHour: number;
  description: string;
};

export const SHICHEN_LIST: Shichen[] = [
  { name: "子", pinyin: "zǐ", startHour: 23, endHour: 0, description: "夜半，鼠活躍" },
  { name: "丑", pinyin: "chǒu", startHour: 1, endHour: 2, description: "雞鳴，牛反芻" },
  { name: "寅", pinyin: "yín", startHour: 3, endHour: 4, description: "平旦，虎覓食" },
  { name: "卯", pinyin: "mǎo", startHour: 5, endHour: 6, description: "日出，兔搗藥" },
  { name: "辰", pinyin: "chén", startHour: 7, endHour: 8, description: "食時，龍行雨" },
  { name: "巳", pinyin: "sì", startHour: 9, endHour: 10, description: "隅中，蛇隱蔽" },
  { name: "午", pinyin: "wǔ", startHour: 11, endHour: 12, description: "日中，馬歇息" },
  { name: "未", pinyin: "wèi", startHour: 13, endHour: 14, description: "日昳，羊吃草" },
  { name: "申", pinyin: "shēn", startHour: 15, endHour: 16, description: "晡時，猴啼叫" },
  { name: "酉", pinyin: "yǒu", startHour: 17, endHour: 18, description: "日入，雞歸巢" },
  { name: "戌", pinyin: "xū", startHour: 19, endHour: 20, description: "黃昏，狗守夜" },
  { name: "亥", pinyin: "hài", startHour: 21, endHour: 22, description: "人定，豬安眠" },
];

export function getCurrentShichen(date: Date = new Date()): Shichen {
  const hour = date.getHours();
  // 子時跨越午夜 (23:00 - 00:59)
  if (hour === 23 || hour === 0) {
    return SHICHEN_LIST[0];
  }
  
  // 其他時辰
  const index = Math.floor((hour + 1) / 2);
  return SHICHEN_LIST[index] || SHICHEN_LIST[0];
}

export function formatShichenTime(shichen: Shichen): string {
  const start = shichen.startHour.toString().padStart(2, '0') + ':00';
  const end = (shichen.endHour).toString().padStart(2, '0') + ':59';
  return `${start} - ${end}`;
}
