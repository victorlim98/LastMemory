export type Mood = '凶' | '平' | '吉';

export interface DiaryEntry {
  id: string;
  uid?: string;
  timestamp: number;
  shichenName: string;
  mood: Mood;
  originalText: string;
  classicalText?: string;
  commentary?: string;
}

export interface AIResponse {
  classicalText: string;
  commentary: string;
}
