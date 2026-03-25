import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { getCurrentShichen, Shichen } from './lib/shichen';
import { DiaryEntry, Mood } from './types';
import { generateDiaryReview } from './services/ai';
import { cn } from './lib/utils';
import { Feather, Loader2, BookOpen, ChevronLeft, ChevronRight, Calendar as CalendarIcon, LogOut } from 'lucide-react';
import { format, isSameDay, startOfMonth, endOfMonth, eachDayOfInterval, addMonths, subMonths, startOfWeek, endOfWeek, isToday } from 'date-fns';
import { auth, db, signInWithGoogle, logout } from './firebase';
import { onAuthStateChanged, User } from 'firebase/auth';
import { collection, query, orderBy, onSnapshot, addDoc, serverTimestamp } from 'firebase/firestore';

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string;
    email?: string | null;
    emailVerified?: boolean;
    isAnonymous?: boolean;
    tenantId?: string | null;
    providerInfo: {
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }[];
  }
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData.map(provider => ({
        providerId: provider.providerId,
        displayName: provider.displayName,
        email: provider.email,
        photoUrl: provider.photoURL
      })) || []
    },
    operationType,
    path
  }
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [isAuthReady, setIsAuthReady] = useState(false);
  
  const [currentShichen, setCurrentShichen] = useState<Shichen>(getCurrentShichen());
  const [entries, setEntries] = useState<DiaryEntry[]>([]);
  const [mood, setMood] = useState<Mood | null>(null);
  const [text, setText] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [activeTab, setActiveTab] = useState<'write' | 'recent' | 'history'>('write');
  const [showLogout, setShowLogout] = useState(false);

  // Calendar State
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());
  const [currentMonth, setCurrentMonth] = useState<Date>(startOfMonth(new Date()));

  // Auth Listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setIsAuthReady(true);
    });
    return () => unsubscribe();
  }, []);

  // Load entries from Firestore
  useEffect(() => {
    if (!isAuthReady || !user) {
      setEntries([]);
      return;
    }

    const path = `users/${user.uid}/entries`;
    const q = query(collection(db, path), orderBy('timestamp', 'desc'));
    
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const loadedEntries: DiaryEntry[] = [];
      snapshot.forEach((doc) => {
        loadedEntries.push({ id: doc.id, ...doc.data() } as DiaryEntry);
      });
      setEntries(loadedEntries);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    });

    return () => unsubscribe();
  }, [user, isAuthReady]);

  // Update shichen every minute
  useEffect(() => {
    const interval = setInterval(() => {
      setCurrentShichen(getCurrentShichen());
    }, 60000);
    return () => clearInterval(interval);
  }, []);

  const handleSubmit = async () => {
    if (!mood) {
      alert("請選擇當下心境（凶、平、吉）");
      return;
    }
    if (!user) return;

    setIsSubmitting(true);
    try {
      const aiResponse = await generateDiaryReview(text, mood, currentShichen.name);
      
      const newEntry = {
        uid: user.uid,
        timestamp: Date.now(),
        shichenName: currentShichen.name,
        mood,
        originalText: text,
        classicalText: aiResponse.classicalText,
        commentary: aiResponse.commentary,
      };

      const path = `users/${user.uid}/entries`;
      try {
        await addDoc(collection(db, path), newEntry);
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, path);
      }

      setText('');
      setMood(null);
      setSelectedDate(new Date()); // Jump to today in history
      setActiveTab('recent'); // Jump to recent (今語)
    } catch (error) {
      alert("史官暫時無法記錄，請稍後再試。");
      console.error(error);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Calendar Logic
  const nextMonth = () => setCurrentMonth(addMonths(currentMonth, 1));
  const prevMonth = () => setCurrentMonth(subMonths(currentMonth, 1));

  const monthStart = startOfMonth(currentMonth);
  const monthEnd = endOfMonth(monthStart);
  const startDate = startOfWeek(monthStart);
  const endDate = endOfWeek(monthEnd);
  const days = eachDayOfInterval({ start: startDate, end: endDate });

  const dayEntries = entries.filter(e => isSameDay(new Date(e.timestamp), selectedDate));
  // Sort by timestamp ascending (morning to night)
  dayEntries.sort((a, b) => a.timestamp - b.timestamp);

  if (!isAuthReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FDFBF7]">
        <Loader2 className="w-8 h-8 animate-spin text-[#1A1A1A]" />
      </div>
    );
  }

  const handleLogin = async () => {
    try {
      await signInWithGoogle();
    } catch (error: any) {
      if (error.code === 'auth/popup-closed-by-user') {
        console.log('Login popup closed by user.');
      } else {
        alert('登入失敗，請稍後再試。');
        console.error(error);
      }
    }
  };

  if (!user) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#FDFBF7] selection:bg-[#EAE7DF] selection:text-[#1A1A1A] p-6">
        <div className="max-w-md w-full space-y-12 text-center">
          <div className="space-y-4">
            <h1 className="text-5xl font-bold tracking-widest text-[#1A1A1A] font-serif">末墨</h1>
            <p className="text-sm text-[#4A4A4A] tracking-[0.3em] uppercase">LastMemory</p>
          </div>
          
          <div className="space-y-6 bg-white p-8 rounded-2xl border border-[#EAE7DF] shadow-sm">
            <p className="text-[#4A4A4A] tracking-widest leading-loose font-serif">
              落筆成史，封存此時。<br />
              請登入以開啟專屬您的史冊。
            </p>
            
            <button
              onClick={handleLogin}
              className="w-full flex items-center justify-center gap-3 px-6 py-4 bg-[#1A1A1A] text-[#FDFBF7] rounded-xl hover:bg-[#2C2C2C] transition-all shadow-sm hover:shadow-md"
            >
              <svg className="w-5 h-5" viewBox="0 0 24 24">
                <path fill="currentColor" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                <path fill="currentColor" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                <path fill="currentColor" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                <path fill="currentColor" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
              </svg>
              <span className="tracking-widest font-medium">以 Google 帳號登入</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen pb-20 selection:bg-[#EAE7DF] selection:text-[#1A1A1A]">
      {/* Header */}
      <header className="sticky top-0 z-10 bg-[#FDFBF7]/80 backdrop-blur-md border-b border-[#EAE7DF]">
        <div className="max-w-2xl mx-auto px-6 py-4 flex justify-between items-center">
          <div className="relative">
            <button 
              onClick={() => setShowLogout(!showLogout)}
              className="flex items-baseline gap-2 hover:opacity-70 transition-opacity"
            >
              <h1 className="text-2xl font-bold tracking-widest text-[#1A1A1A]">末墨</h1>
              <span className="text-xs text-[#4A4A4A] tracking-widest uppercase hidden sm:inline-block">LastMemory</span>
            </button>
            
            <AnimatePresence>
              {showLogout && (
                <motion.div
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  className="absolute top-full left-0 mt-2 bg-white border border-[#EAE7DF] rounded-lg shadow-lg py-2 w-48 z-50"
                >
                  <div className="px-4 py-2 border-b border-[#EAE7DF] mb-2">
                    <p className="text-xs text-[#4A4A4A] truncate">{user.email}</p>
                  </div>
                  <button
                    onClick={logout}
                    className="w-full text-left px-4 py-2 text-sm text-[#C3272B] hover:bg-[#FDFBF7] flex items-center gap-2 transition-colors"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>登出史冊</span>
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
          <div className="flex gap-4">
            <button 
              onClick={() => setActiveTab('write')}
              className={cn("text-sm transition-colors", activeTab === 'write' ? "text-[#C3272B] font-medium" : "text-[#4A4A4A] hover:text-[#1A1A1A]")}
            >
              落筆
            </button>
            <button 
              onClick={() => setActiveTab('recent')}
              className={cn("text-sm transition-colors", activeTab === 'recent' ? "text-[#C3272B] font-medium" : "text-[#4A4A4A] hover:text-[#1A1A1A]")}
            >
              今語
            </button>
            <button 
              onClick={() => setActiveTab('history')}
              className={cn("text-sm transition-colors", activeTab === 'history' ? "text-[#C3272B] font-medium" : "text-[#4A4A4A] hover:text-[#1A1A1A]")}
            >
              史冊
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-6 mt-8">
        <AnimatePresence mode="wait">
          {activeTab === 'write' && (
            <motion.div
              key="write"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.4, ease: "easeOut" }}
              className="space-y-12"
            >
              {/* Shichen Display */}
              <div className="text-center space-y-4 my-16">
                <div className="inline-flex items-center justify-center w-24 h-24 rounded-full border border-[#EAE7DF] bg-white shadow-sm relative">
                  <span className="text-4xl font-serif text-[#1A1A1A]">{currentShichen.name}</span>
                  <div className="absolute -bottom-2 bg-[#FDFBF7] px-2 text-xs text-[#4A4A4A] border border-[#EAE7DF] rounded-full">
                    {currentShichen.pinyin}
                  </div>
                </div>
                <p className="text-[#4A4A4A] text-sm tracking-widest">{currentShichen.description}</p>
              </div>

              {/* Mood Selector */}
              <div className="space-y-6">
                <p className="text-center text-sm text-[#4A4A4A] tracking-widest">此時心境為何？</p>
                <div className="flex justify-center gap-8">
                  {(['凶', '平', '吉'] as Mood[]).map((m) => (
                    <button
                      key={m}
                      onClick={() => setMood(m)}
                      className={cn(
                        "w-16 h-16 rounded-full border transition-all duration-300 flex items-center justify-center text-xl font-serif",
                        mood === m 
                          ? m === '凶' ? "border-[#1A1A1A] bg-[#1A1A1A] text-[#FDFBF7] shadow-md scale-110" 
                          : m === '吉' ? "border-[#C3272B] bg-[#C3272B] text-[#FDFBF7] shadow-md scale-110"
                          : "border-[#4A4A4A] bg-[#4A4A4A] text-[#FDFBF7] shadow-md scale-110"
                          : "border-[#EAE7DF] text-[#4A4A4A] hover:border-[#4A4A4A] bg-white"
                      )}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>

              {/* Text Input */}
              <div className="space-y-4">
                <textarea
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder="留白亦可。若有思緒，請落筆..."
                  className="w-full h-40 p-6 bg-white border border-[#EAE7DF] rounded-lg focus:outline-none focus:border-[#4A4A4A] focus:ring-1 focus:ring-[#4A4A4A] resize-none transition-all placeholder:text-[#EAE7DF] text-[#1A1A1A] leading-relaxed"
                />
                
                <div className="flex justify-end">
                  <button
                    onClick={handleSubmit}
                    disabled={isSubmitting || !mood}
                    className="flex items-center gap-2 px-8 py-3 bg-[#1A1A1A] text-[#FDFBF7] rounded-full hover:bg-[#2C2C2C] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>史官記錄中...</span>
                      </>
                    ) : (
                      <>
                        <Feather className="w-4 h-4" />
                        <span>封存此時</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </motion.div>
          )}

          {activeTab === 'recent' && (
            <motion.div
              key="recent"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.4, ease: "easeOut" }}
              className="space-y-12"
            >
              {entries.length === 0 ? (
                <div className="text-center py-20 text-[#4A4A4A] flex flex-col items-center gap-4">
                  <BookOpen className="w-12 h-12 opacity-20" />
                  <p className="tracking-widest">史冊尚空，待君落筆。</p>
                </div>
              ) : (
                <div className="space-y-16 relative before:absolute before:inset-0 before:ml-6 before:-translate-x-px md:before:mx-auto md:before:translate-x-0 before:h-full before:w-0.5 before:bg-gradient-to-b before:from-transparent before:via-[#EAE7DF] before:to-transparent">
                  {entries.map((entry) => (
                    <div key={entry.id} className="relative flex items-center justify-between md:justify-normal md:odd:flex-row-reverse group is-active">
                      {/* Timeline Dot */}
                      <div className="flex items-center justify-center w-12 h-12 rounded-full border-4 border-[#FDFBF7] bg-[#1A1A1A] text-[#FDFBF7] shrink-0 md:order-1 md:group-odd:-translate-x-1/2 md:group-even:translate-x-1/2 shadow-sm z-10 font-serif text-lg">
                        {entry.shichenName}
                      </div>
                      
                      {/* Content Card */}
                      <div className="w-[calc(100%-4rem)] md:w-[calc(50%-3rem)] p-6 rounded-xl bg-white border border-[#EAE7DF] shadow-sm hover:shadow-md transition-shadow">
                        <div className="flex justify-between items-start mb-4">
                          <span className="text-xs text-[#4A4A4A] tracking-wider">
                            {new Date(entry.timestamp).toLocaleDateString('zh-TW', { month: 'long', day: 'numeric' })}
                          </span>
                          <span className={cn(
                            "text-xs px-2 py-1 rounded-full border",
                            entry.mood === '凶' ? "border-[#1A1A1A] text-[#1A1A1A]" : 
                            entry.mood === '吉' ? "border-[#C3272B] text-[#C3272B]" : 
                            "border-[#4A4A4A] text-[#4A4A4A]"
                          )}>
                            {entry.mood}
                          </span>
                        </div>
                        
                        {entry.originalText && (
                          <div className="mb-6">
                            <p className="text-sm text-[#4A4A4A] leading-relaxed whitespace-pre-wrap">
                              {entry.originalText}
                            </p>
                          </div>
                        )}
                        
                        {entry.classicalText && (
                          <div className="mb-6 pl-4 border-l-2 border-[#EAE7DF]">
                            <p className="font-serif text-[#1A1A1A] leading-loose text-lg">
                              {entry.classicalText}
                            </p>
                          </div>
                        )}
                        
                        {entry.commentary && (
                          <div className="pt-4 border-t border-dashed border-[#EAE7DF]">
                            <p className="text-xs font-bold text-[#C3272B] mb-2 tracking-widest">太史公曰：</p>
                            <p className="text-sm text-[#4A4A4A] leading-relaxed">
                              {entry.commentary}
                            </p>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </motion.div>
          )}

          {activeTab === 'history' && (
            <motion.div
              key="history"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.4, ease: "easeOut" }}
              className="space-y-8"
            >
              {/* Calendar Section */}
              <div className="bg-white p-6 rounded-xl border border-[#EAE7DF] shadow-sm">
                <div className="flex justify-between items-center mb-6">
                  <button onClick={prevMonth} className="p-2 hover:bg-[#FDFBF7] rounded-full text-[#4A4A4A] transition-colors"><ChevronLeft className="w-5 h-5" /></button>
                  <h2 className="text-lg font-serif font-bold tracking-widest text-[#1A1A1A] flex items-center gap-2">
                    <CalendarIcon className="w-4 h-4 opacity-50" />
                    {format(currentMonth, 'yyyy年 MM月')}
                  </h2>
                  <button onClick={nextMonth} className="p-2 hover:bg-[#FDFBF7] rounded-full text-[#4A4A4A] transition-colors"><ChevronRight className="w-5 h-5" /></button>
                </div>
                <div className="grid grid-cols-7 gap-y-4 gap-x-2 text-center">
                  {['日', '一', '二', '三', '四', '五', '六'].map(d => (
                    <div key={d} className="text-xs text-[#4A4A4A] font-medium">{d}</div>
                  ))}
                  {days.map(day => {
                    const hasEntry = entries.some(e => isSameDay(new Date(e.timestamp), day));
                    const isSelected = isSameDay(day, selectedDate);
                    const isCurrentMonth = day.getMonth() === currentMonth.getMonth();
                    const isTodayDate = isToday(day);
                    
                    return (
                      <button
                        key={day.toString()}
                        onClick={() => setSelectedDate(day)}
                        className={cn(
                          "h-10 w-10 mx-auto rounded-full flex items-center justify-center text-sm transition-all relative",
                          !isCurrentMonth ? "text-gray-300" : "text-[#1A1A1A]",
                          isSelected ? "bg-[#1A1A1A] text-[#FDFBF7] shadow-md" : "hover:bg-[#FDFBF7]",
                          isTodayDate && !isSelected ? "font-bold border border-[#EAE7DF]" : ""
                        )}
                      >
                        {format(day, 'd')}
                        {hasEntry && !isSelected && (
                          <span className="absolute bottom-1 w-1 h-1 rounded-full bg-[#C3272B]"></span>
                        )}
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Bamboo Scroll Section */}
              <div className="relative w-full overflow-hidden rounded-xl shadow-lg border-2 border-[#CBA153]/40 bg-[#E6D5A7]">
                <div className="vertical-rl h-[500px] w-full overflow-x-auto overflow-y-hidden bamboo-scroll py-12 px-8 content-start">
                  <div className="bamboo-scroll-string top" />
                  <div className="bamboo-scroll-string bottom" />
                  
                  {dayEntries.length === 0 ? (
                    <div className="h-full flex items-center justify-center text-[#8B4513]/60 tracking-widest font-serif text-lg z-10 relative w-full">
                      是日無事，未留墨跡。
                    </div>
                  ) : (
                    dayEntries.map(entry => (
                      <div key={entry.id} className="inline-block h-full ml-16 first:ml-0 z-10 relative">
                        {/* Header */}
                        <div className="mt-0 mb-6 flex items-center">
                          <span className="text-lg font-bold text-[#1A1A1A] bg-[#FDFBF7]/80 px-1 py-3 rounded-sm border border-[#CBA153]/50 shadow-sm">
                            {entry.shichenName}時
                          </span>
                          <span className={cn(
                            "mt-4 w-8 h-8 flex items-center justify-center rounded-full border-2 text-sm font-bold shadow-sm bg-[#FDFBF7]/80",
                            entry.mood === '凶' ? "border-[#1A1A1A] text-[#1A1A1A]" : 
                            entry.mood === '吉' ? "border-[#C3272B] text-[#C3272B]" : 
                            "border-[#8B4513] text-[#8B4513]"
                          )}>
                            {entry.mood}
                          </span>
                        </div>
                        
                        {/* Classical Text */}
                        <p className="text-xl font-serif leading-[2.5] tracking-[0.3em] text-[#1A1A1A] ml-4">
                          {entry.classicalText}
                        </p>
                        
                        {/* Commentary */}
                        {entry.commentary && (
                          <div className="ml-6 border-t border-dashed border-[#8B4513]/40 pt-4 mt-4">
                            <p className="text-sm font-bold text-[#C3272B] tracking-widest mb-2">太史公曰</p>
                            <p className="text-base font-serif leading-[2] tracking-[0.2em] text-[#4A4A4A]">
                              {entry.commentary}
                            </p>
                          </div>
                        )}
                        
                        {/* Original Text */}
                        {entry.originalText && (
                          <p className="ml-6 text-sm font-sans leading-[2] tracking-widest text-[#8B4513]/60 opacity-80 mt-4">
                            「{entry.originalText}」
                          </p>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>
    </div>
  );
}
