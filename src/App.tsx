import { useState, useEffect, useRef } from 'react';
import { Mic, MicOff, Languages, Moon, Sun, Settings2, Volume2, History } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { GeminiLiveClient } from './lib/gemini-live';
import { AudioRecorder } from './lib/AudioRecorder';

const LANGUAGES = [
  { name: 'Português (Brasil)', code: 'Portuguese (Brazil)' },
  { name: 'English (US)', code: 'English (US)' },
  { name: 'Español', code: 'Spanish' },
  { name: 'Français', code: 'French' },
  { name: 'Deutsch', code: 'German' },
  { name: 'Italiano', code: 'Italian' },
  { name: '日本語', code: 'Japanese' },
  { name: '한국어', code: 'Korean' },
  { name: '中文', code: 'Chinese' },
  { name: 'Русский', code: 'Russian' },
];

const SOURCE_LANGUAGES = [
  { name: 'Auto-detectar', code: 'Auto-detect' },
  ...LANGUAGES
];

export default function App() {
  const [isDark, setIsDark] = useState(() => window.matchMedia('(prefers-color-scheme: dark)').matches);
  const [sourceLang, setSourceLang] = useState('Auto-detect');
  const [targetLang, setTargetLang] = useState('Portuguese (Brazil)');
  const [isListening, setIsListening] = useState(false);
  const [currentTranscription, setCurrentTranscription] = useState('');

  const clientRef = useRef<GeminiLiveClient | null>(null);
  const recorderRef = useRef<AudioRecorder | null>(null);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
  }, [isDark]);

  const toggleListening = async () => {
    if (isListening) {
      await stopListening();
    } else {
      await startListening();
    }
  };

  const swapLanguages = () => {
    if (isListening) return;
    const oldSource = sourceLang;
    const oldTarget = targetLang;
    
    // If source was Auto-detect, we can't swap perfectly, 
    // but usually user means to go back to what happened last.
    // For now, simple swap if both are specific languages.
    if (oldSource !== 'Auto-detect') {
       setSourceLang(oldTarget);
       setTargetLang(oldSource);
    } else {
       // Just flip target and set source as common counterpart
       setSourceLang(oldTarget);
       setTargetLang('English (US)');
    }
  };

  const startListening = async () => {
    try {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        alert("API Key not found. Please configure it in the Secrets panel.");
        return;
      }

      clientRef.current = new GeminiLiveClient(apiKey);
      await clientRef.current.connect({
        model: "gemini-3.1-flash-live-preview",
        sourceLanguage: sourceLang,
        targetLanguage: targetLang
      }, (text, isModel) => {
        if (isModel) {
          setCurrentTranscription(text);
        }
      });

      recorderRef.current = new AudioRecorder(async (base64) => {
        if (clientRef.current) {
          await clientRef.current.sendAudio(base64);
        }
      });

      await recorderRef.current.start();
      setIsListening(true);
    } catch (error) {
      console.error("Failed to start listening:", error);
      alert("Error accessing microphone or connecting to API.");
    }
  };

  const stopListening = async () => {
    if (recorderRef.current) await recorderRef.current.stop();
    if (clientRef.current) await clientRef.current.disconnect();
    setIsListening(false);
    setCurrentTranscription('');
  };

  return (
    <div className="min-h-screen flex flex-col p-6 md:p-10 max-w-2xl mx-auto space-y-10">
      {/* Header */}
      <header className="flex justify-between items-center">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-gradient-to-tr from-[#4285F4] to-[#9B72CB] rounded-full flex items-center justify-center shadow-lg shadow-blue-500/10">
             <Languages className="text-white w-6 h-6" />
          </div>
          <span className="font-semibold text-xl tracking-tight">LinguaFlow</span>
        </div>
        
        <div className="flex items-center gap-2 bg-card/80 backdrop-blur-md px-2 py-1 rounded-full border border-border shadow-sm">
           <Button 
            variant="ghost" 
            size="sm" 
            onClick={() => setIsDark(false)}
            className={`rounded-full px-4 text-xs font-bold transition-all ${!isDark ? 'bg-muted text-primary' : 'text-muted-foreground'}`}
          >
            LIGHT
          </Button>
          <Button 
            variant="ghost" 
            size="sm" 
            onClick={() => setIsDark(true)}
            className={`rounded-full px-4 text-xs font-bold transition-all ${isDark ? 'bg-muted text-primary' : 'text-muted-foreground'}`}
          >
            DARK
          </Button>
        </div>
      </header>

      {/* Main Translation View */}
      <Card className="flex-1 samsung-card p-10 flex flex-col justify-center items-center min-h-[400px] relative overflow-hidden">
        <div className="absolute top-8 left-10 flex items-center gap-2">
          <div className={`w-2 h-2 rounded-full ${isListening ? 'bg-red-500 animate-pulse' : 'bg-gray-300'}`}></div>
          <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">
            {isListening ? 'Listening Live' : 'Ready to translate'}
          </span>
        </div>
        
        <div className="w-full space-y-8 flex flex-col items-center">
          <AnimatePresence mode="wait">
            {currentTranscription ? (
              <motion.div
                key="transcription"
                initial={{ opacity: 0, scale: 0.95, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="text-center space-y-8"
              >
                {/* Waveform Visualization */}
                {isListening && (
                  <div className="flex items-center justify-center gap-1 h-20">
                    {[0, 1, 2, 3, 4, 3, 2, 1, 0].map((_, i) => (
                      <motion.div
                        key={i}
                        animate={{ 
                          height: [12, 12 + Math.random() * 40, 12],
                          opacity: [0.2, 0.8, 0.2]
                        }}
                        transition={{ 
                          repeat: Infinity, 
                          duration: 0.5 + Math.random() * 0.5,
                          delay: i * 0.1 
                        }}
                        className={`wave-bar w-1.5 rounded-full ${i % 2 === 0 ? 'bg-primary' : 'bg-purple-500'}`}
                      />
                    ))}
                  </div>
                )}
                <p className="text-2xl md:text-3xl font-medium leading-relaxed italic text-foreground max-w-md mx-auto">
                  "{currentTranscription}"
                </p>
                <div className="flex items-center justify-center gap-2 text-primary/60">
                   <Volume2 className="w-4 h-4" />
                   <span className="text-[10px] font-bold uppercase tracking-widest">Voice Output Active</span>
                </div>
              </motion.div>
            ) : (
              <motion.div
                key="placeholder"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="text-center space-y-6"
              >
                <div className="w-24 h-24 bg-muted rounded-full flex items-center justify-center mx-auto transition-transform hover:scale-105">
                   <Mic className="w-10 h-10 text-muted-foreground opacity-30" />
                </div>
                <div className="space-y-2">
                  <h2 className="text-xl font-medium">Toque para começar</h2>
                  <p className="text-sm text-muted-foreground max-w-[280px]">
                    Tradução simultânea em tempo real. Eu ouvirei e falarei em {targetLang}.
                  </p>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </Card>

      {/* Control Bar */}
      <footer className="flex justify-center pb-8 sticky bottom-0 z-10 w-full">
        <div className="bg-card/90 backdrop-blur-xl rounded-[40px] px-6 py-4 shadow-2xl border border-border flex items-center gap-6 md:gap-10 w-full max-w-lg mx-auto">
          
          {/* Source Language */}
          <div className="flex-1 flex flex-col items-center group">
             <Select value={sourceLang} onValueChange={setSourceLang} disabled={isListening}>
                <SelectTrigger className="flex flex-col items-center gap-1 border-none bg-transparent hover:bg-accent/50 rounded-2xl px-2 h-auto focus:ring-0 cursor-pointer w-full">
                   <span className="text-[10px] font-bold uppercase text-muted-foreground tracking-widest">Origem</span>
                   <span className="text-sm font-semibold truncate group-hover:text-primary transition-colors">
                      {SOURCE_LANGUAGES.find(l => l.code === sourceLang)?.name.split(' ')[0] || sourceLang}
                   </span>
                </SelectTrigger>
                <SelectContent className="rounded-2xl border-border min-w-[200px]">
                   {SOURCE_LANGUAGES.map(lang => (
                      <SelectItem key={lang.code} value={lang.code} className="rounded-lg py-3">{lang.name}</SelectItem>
                   ))}
                </SelectContent>
             </Select>
          </div>

          <div className="flex items-center gap-4">
             {/* Swap Button */}
             <Button 
                variant="ghost" 
                size="icon" 
                onClick={swapLanguages}
                disabled={isListening || sourceLang === 'Auto-detect'}
                className="w-10 h-10 rounded-full hover:bg-accent text-muted-foreground disabled:opacity-20"
             >
                <motion.div whileTap={{ rotate: 180 }} transition={{ duration: 0.3 }}>
                   <History className="w-5 h-5" />
                </motion.div>
             </Button>

             {/* Main Recording Button */}
             <motion.button
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                onClick={toggleListening}
                className={`
                   w-16 h-16 md:w-20 md:h-20 rounded-full flex items-center justify-center shadow-lg transition-all duration-300 border-4 border-card
                   ${isListening ? 'bg-red-500 shadow-red-500/20' : 'bg-gradient-to-b from-[#4285F4] to-[#2B63D9] shadow-blue-500/20'}
                `}
             >
                {isListening ? (
                   <MicOff className="text-white w-8 h-8" />
                ) : (
                   <Mic className="text-white w-8 h-8" />
                )}
             </motion.button>

             <Button variant="ghost" size="icon" className="w-10 h-10 rounded-full hover:bg-accent text-muted-foreground">
                <Settings2 className="w-5 h-5" />
             </Button>
          </div>

          {/* Target Language */}
          <div className="flex-1 flex flex-col items-center group">
             <Select value={targetLang} onValueChange={setTargetLang} disabled={isListening}>
                <SelectTrigger className="flex flex-col items-center gap-1 border-none bg-transparent hover:bg-accent/50 rounded-2xl px-2 h-auto focus:ring-0 cursor-pointer w-full">
                   <span className="text-[10px] font-bold uppercase text-muted-foreground tracking-widest">Destino</span>
                   <span className="text-sm font-semibold truncate group-hover:text-primary transition-colors">
                      {LANGUAGES.find(l => l.code === targetLang)?.name.split(' ')[0] || targetLang}
                   </span>
                </SelectTrigger>
                <SelectContent align="end" className="rounded-2xl border-border min-w-[200px]">
                   {LANGUAGES.map(lang => (
                      <SelectItem key={lang.code} value={lang.code} className="rounded-lg py-3">{lang.name}</SelectItem>
                   ))}
                </SelectContent>
             </Select>
          </div>

        </div>
      </footer>
    </div>
  );
}
