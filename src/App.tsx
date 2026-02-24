import React, { useState, useEffect, useRef } from "react";
import { 
  Mic, 
  Square, 
  Moon, 
  Sparkles, 
  History, 
  ChevronRight, 
  Send, 
  Loader2, 
  Image as ImageIcon,
  Brain,
  MessageSquare,
  Trash2,
  Plus
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import Markdown from "react-markdown";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { transcribeDream, interpretDream, generateDreamImage, chatAboutDream } from "./services/geminiService";

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

interface Dream {
  id: number;
  title: string;
  content: string;
  transcription: string;
  interpretation: string;
  image_url: string;
  created_at: string;
  messages?: ChatMessage[];
}

interface ChatMessage {
  id?: number;
  role: "user" | "model";
  content: string;
}

export default function App() {
  const [dreams, setDreams] = useState<Dream[]>([]);
  const [selectedDream, setSelectedDream] = useState<Dream | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [imageSize, setImageSize] = useState<"1K" | "2K" | "4K">("1K");
  const [chatInput, setChatInput] = useState("");
  const [isChatLoading, setIsChatLoading] = useState(false);
  const [hasKey, setHasKey] = useState(false);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    fetchDreams();
    checkApiKey();
  }, []);

  const checkApiKey = async () => {
    if (window.aistudio) {
      const selected = await window.aistudio.hasSelectedApiKey();
      setHasKey(selected);
    }
  };

  const fetchDreams = async () => {
    const res = await fetch("/api/dreams");
    const data = await res.json();
    setDreams(data);
  };

  const fetchDreamDetail = async (id: number) => {
    const res = await fetch(`/api/dreams/${id}`);
    const data = await res.json();
    setSelectedDream(data);
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];

      mediaRecorder.ondataavailable = (event) => {
        audioChunksRef.current.push(event.data);
      };

      mediaRecorder.onstop = async () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: "audio/webm" });
        const reader = new FileReader();
        reader.readAsDataURL(audioBlob);
        reader.onloadend = async () => {
          const base64Audio = (reader.result as string).split(",")[1];
          processDream(base64Audio);
        };
      };

      mediaRecorder.start();
      setIsRecording(true);
      setRecordingTime(0);
      timerRef.current = setInterval(() => {
        setRecordingTime((prev) => prev + 1);
      }, 1000);
    } catch (err) {
      console.error("Error accessing microphone:", err);
      alert("Microphone access denied.");
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      if (timerRef.current) clearInterval(timerRef.current);
    }
  };

  const processDream = async (audioBase64: string) => {
    setIsProcessing(true);
    try {
      // 1. Transcribe
      const transcription = await transcribeDream(audioBase64);
      
      // 2. Interpret
      const interpretation = await interpretDream(transcription || "");

      // 3. Generate Image
      const imageUrl = await generateDreamImage(transcription || "", imageSize);

      // 4. Save to DB
      const res = await fetch("/api/dreams", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: `Dream of ${new Date().toLocaleDateString()}`,
          content: transcription,
          transcription,
          interpretation,
          image_url: imageUrl,
        }),
      });
      const { id } = await res.json();
      
      await fetchDreams();
      await fetchDreamDetail(id);
    } catch (err) {
      console.error("Error processing dream:", err);
      alert("Failed to process dream. Please try again.");
    } finally {
      setIsProcessing(false);
    }
  };

  const deleteDream = async (id: number) => {
    if (!confirm("Are you sure you want to delete this dream?")) return;
    await fetch(`/api/dreams/${id}`, { method: "DELETE" });
    setSelectedDream(null);
    fetchDreams();
  };

  const handleSendMessage = async () => {
    if (!chatInput.trim() || !selectedDream || isChatLoading) return;

    const userMsg = chatInput;
    setChatInput("");
    setIsChatLoading(true);

    // Optimistic update
    const updatedDream = { ...selectedDream };
    updatedDream.messages = [...(updatedDream.messages || []), { role: "user", content: userMsg } as ChatMessage];
    setSelectedDream(updatedDream);

    try {
      // Save user message
      await fetch(`/api/dreams/${selectedDream.id}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: "user", content: userMsg }),
      });

      // Get AI response
      const aiResponse = await chatAboutDream(selectedDream.content, updatedDream.messages, userMsg);

      // Save AI message
      await fetch(`/api/dreams/${selectedDream.id}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: "model", content: aiResponse }),
      });

      await fetchDreamDetail(selectedDream.id);
    } catch (err) {
      console.error("Chat error:", err);
    } finally {
      setIsChatLoading(false);
    }
  };

  const openKeySelector = async () => {
    if (window.aistudio) {
      await window.aistudio.openSelectKey();
      setHasKey(true);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 py-8 md:py-12">
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-12">
        <div className="flex items-center gap-4">
          <div className="p-3 bg-orange-500/20 rounded-2xl">
            <Moon className="w-8 h-8 text-orange-400" />
          </div>
          <div>
            <h1 className="text-4xl font-serif italic font-light tracking-tight text-orange-100">Oneiros</h1>
            <p className="text-white/40 text-sm uppercase tracking-widest font-mono">Surreal Dream Journal</p>
          </div>
        </div>

        <div className="flex items-center gap-4">
          {!hasKey && (
            <button 
              onClick={openKeySelector}
              className="px-4 py-2 bg-white/5 border border-white/10 rounded-full text-xs font-mono uppercase tracking-wider hover:bg-white/10 transition-colors"
            >
              Set API Key for Images
            </button>
          )}
          <div className="flex bg-white/5 p-1 rounded-full border border-white/10">
            {(["1K", "2K", "4K"] as const).map((size) => (
              <button
                key={size}
                onClick={() => setImageSize(size)}
                className={cn(
                  "px-3 py-1 rounded-full text-[10px] font-mono transition-all",
                  imageSize === size ? "bg-orange-500 text-white" : "text-white/40 hover:text-white"
                )}
              >
                {size}
              </button>
            ))}
          </div>
        </div>
      </header>

      <main className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Sidebar: Dream List & Recorder */}
        <div className="lg:col-span-4 space-y-6">
          <section className="glass p-6 space-y-6">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-serif italic text-orange-200">Record Dream</h2>
              {isRecording && (
                <span className="flex items-center gap-2 text-red-400 font-mono text-xs animate-pulse">
                  <span className="w-2 h-2 bg-red-400 rounded-full" />
                  {Math.floor(recordingTime / 60)}:{(recordingTime % 60).toString().padStart(2, '0')}
                </span>
              )}
            </div>
            
            <div className="flex flex-col items-center gap-4">
              <button
                onClick={isRecording ? stopRecording : startRecording}
                disabled={isProcessing}
                className={cn(
                  "w-24 h-24 rounded-full flex items-center justify-center transition-all duration-500 shadow-2xl",
                  isRecording 
                    ? "bg-red-500/20 border-2 border-red-500 text-red-500 scale-110" 
                    : "bg-orange-500 text-white hover:scale-105 hover:shadow-orange-500/20",
                  isProcessing && "opacity-50 cursor-not-allowed"
                )}
              >
                {isRecording ? <Square className="w-8 h-8 fill-current" /> : <Mic className="w-8 h-8" />}
              </button>
              <p className="text-xs text-white/40 font-mono uppercase tracking-widest">
                {isRecording ? "Tap to finish" : isProcessing ? "Processing..." : "Tap to record"}
              </p>
            </div>

            {isProcessing && (
              <div className="pt-4 space-y-3">
                <div className="flex items-center gap-3 text-sm text-orange-200/60">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Transcribing & Analyzing...</span>
                </div>
                <div className="h-1 bg-white/5 rounded-full overflow-hidden">
                  <motion.div 
                    className="h-full bg-orange-500"
                    initial={{ width: "0%" }}
                    animate={{ width: "100%" }}
                    transition={{ duration: 15, ease: "linear" }}
                  />
                </div>
              </div>
            )}
          </section>

          <section className="glass p-6 flex flex-col h-[500px]">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-lg font-serif italic text-orange-200">History</h2>
              <History className="w-4 h-4 text-white/20" />
            </div>
            <div className="flex-1 overflow-y-auto space-y-3 pr-2 custom-scrollbar">
              {dreams.map((dream) => (
                <button
                  key={dream.id}
                  onClick={() => fetchDreamDetail(dream.id)}
                  className={cn(
                    "w-full text-left p-4 rounded-2xl transition-all border group",
                    selectedDream?.id === dream.id 
                      ? "bg-orange-500/10 border-orange-500/30" 
                      : "bg-white/5 border-transparent hover:border-white/10"
                  )}
                >
                  <div className="flex justify-between items-start mb-1">
                    <span className="text-xs font-mono text-white/30 uppercase tracking-tighter">
                      {new Date(dream.created_at).toLocaleDateString()}
                    </span>
                    <ChevronRight className={cn(
                      "w-4 h-4 transition-transform",
                      selectedDream?.id === dream.id ? "text-orange-400 translate-x-1" : "text-white/10"
                    )} />
                  </div>
                  <p className="text-sm font-medium text-white/80 line-clamp-1 group-hover:text-white">
                    {dream.content.substring(0, 50)}...
                  </p>
                </button>
              ))}
              {dreams.length === 0 && (
                <div className="h-full flex flex-col items-center justify-center text-center opacity-20">
                  <Sparkles className="w-12 h-12 mb-4" />
                  <p className="text-sm">No dreams recorded yet</p>
                </div>
              )}
            </div>
          </section>
        </div>

        {/* Main Content: Dream Detail */}
        <div className="lg:col-span-8">
          <AnimatePresence mode="wait">
            {selectedDream ? (
              <motion.div
                key={selectedDream.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -20 }}
                className="space-y-8"
              >
                {/* Dream Visualization */}
                <section className="relative aspect-video rounded-3xl overflow-hidden glass group">
                  {selectedDream.image_url ? (
                    <>
                      <img 
                        src={selectedDream.image_url} 
                        alt="Dream visualization" 
                        className="w-full h-full object-cover transition-transform duration-1000 group-hover:scale-105"
                        referrerPolicy="no-referrer"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />
                      <div className="absolute bottom-6 left-8 right-8 flex justify-between items-end">
                        <div>
                          <div className="flex items-center gap-2 text-orange-400 mb-2">
                            <Sparkles className="w-4 h-4" />
                            <span className="text-[10px] uppercase tracking-[0.2em] font-mono">AI Visualization</span>
                          </div>
                          <h3 className="text-2xl font-serif italic text-white">The Core Subconscious Image</h3>
                        </div>
                        <button 
                          onClick={() => deleteDream(selectedDream.id)}
                          className="p-3 bg-red-500/20 text-red-400 rounded-full hover:bg-red-500/40 transition-colors"
                          title="Delete Dream"
                        >
                          <Trash2 className="w-5 h-5" />
                        </button>
                      </div>
                    </>
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center text-white/20">
                      <ImageIcon className="w-12 h-12 mb-4" />
                      <p>No visualization generated</p>
                    </div>
                  )}
                </section>

                {/* Interpretation & Transcription */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                  <section className="glass p-8 space-y-6">
                    <div className="flex items-center gap-3 text-orange-200">
                      <Brain className="w-5 h-5" />
                      <h3 className="text-xl font-serif italic">Psychological Analysis</h3>
                    </div>
                    <div className="markdown-body text-sm">
                      <Markdown>{selectedDream.interpretation}</Markdown>
                    </div>
                  </section>

                  <section className="glass p-8 space-y-6 flex flex-col">
                    <div className="flex items-center gap-3 text-orange-200">
                      <MessageSquare className="w-5 h-5" />
                      <h3 className="text-xl font-serif italic">Dream Guide Chat</h3>
                    </div>
                    
                    <div className="flex-1 overflow-y-auto space-y-4 pr-2 custom-scrollbar max-h-[400px]">
                      <div className="bg-white/5 p-4 rounded-2xl text-sm text-white/60 italic">
                        "Welcome back from the depths. What symbols from this dream should we explore further?"
                      </div>
                      {selectedDream.messages?.map((msg, i) => (
                        <div 
                          key={i} 
                          className={cn(
                            "p-4 rounded-2xl text-sm max-w-[85%]",
                            msg.role === "user" 
                              ? "bg-orange-500/20 border border-orange-500/20 ml-auto text-orange-100" 
                              : "bg-white/5 text-white/80"
                          )}
                        >
                          {msg.content}
                        </div>
                      ))}
                      {isChatLoading && (
                        <div className="bg-white/5 p-4 rounded-2xl text-sm text-white/40 flex items-center gap-2">
                          <Loader2 className="w-3 h-3 animate-spin" />
                          The Guide is reflecting...
                        </div>
                      )}
                    </div>

                    <div className="relative mt-4">
                      <input
                        type="text"
                        value={chatInput}
                        onChange={(e) => setChatInput(e.target.value)}
                        onKeyDown={(e) => e.key === "Enter" && handleSendMessage()}
                        placeholder="Ask about a symbol..."
                        className="w-full bg-white/5 border border-white/10 rounded-full py-3 pl-6 pr-12 text-sm focus:outline-none focus:border-orange-500/50 transition-colors"
                      />
                      <button 
                        onClick={handleSendMessage}
                        disabled={!chatInput.trim() || isChatLoading}
                        className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-orange-400 hover:text-orange-300 disabled:opacity-20 transition-colors"
                      >
                        <Send className="w-4 h-4" />
                      </button>
                    </div>
                  </section>
                </div>

                <section className="glass p-8">
                  <h3 className="text-sm font-mono uppercase tracking-widest text-white/30 mb-4">Original Transcription</h3>
                  <p className="text-white/60 leading-relaxed italic">"{selectedDream.transcription}"</p>
                </section>
              </motion.div>
            ) : (
              <div className="h-full min-h-[600px] flex flex-col items-center justify-center text-center glass p-12">
                <div className="relative mb-8">
                  <motion.div 
                    className="absolute inset-0 bg-orange-500/20 blur-3xl rounded-full"
                    animate={{ scale: [1, 1.2, 1], opacity: [0.3, 0.6, 0.3] }}
                    transition={{ duration: 4, repeat: Infinity }}
                  />
                  <Moon className="w-24 h-24 text-orange-400 relative z-10 animate-float" />
                </div>
                <h2 className="text-3xl font-serif italic text-orange-100 mb-4">Enter the Dreamscape</h2>
                <p className="text-white/40 max-w-md mx-auto leading-relaxed">
                  Record your dream while it's fresh. Oneiros will translate your subconscious imagery into art and insight.
                </p>
                <div className="mt-12 grid grid-cols-3 gap-8 opacity-20">
                  <div className="flex flex-col items-center gap-2">
                    <Mic className="w-6 h-6" />
                    <span className="text-[10px] uppercase font-mono tracking-widest">Voice</span>
                  </div>
                  <div className="flex flex-col items-center gap-2">
                    <Sparkles className="w-6 h-6" />
                    <span className="text-[10px] uppercase font-mono tracking-widest">Art</span>
                  </div>
                  <div className="flex flex-col items-center gap-2">
                    <Brain className="w-6 h-6" />
                    <span className="text-[10px] uppercase font-mono tracking-widest">Insight</span>
                  </div>
                </div>
              </div>
            )}
          </AnimatePresence>
        </div>
      </main>

      <footer className="mt-24 pt-8 border-t border-white/5 flex flex-col md:flex-row justify-between items-center gap-4 text-white/20 text-[10px] font-mono uppercase tracking-[0.3em]">
        <p>© {new Date().getFullYear()} Oneiros Collective</p>
        <div className="flex gap-8">
          <span>Subconscious Mapping</span>
          <span>Archetypal Database</span>
          <span>Neural Synthesis</span>
        </div>
      </footer>

      <style>{`
        .custom-scrollbar::-webkit-scrollbar {
          width: 4px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: transparent;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: rgba(255, 255, 255, 0.1);
          border-radius: 10px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background: rgba(255, 255, 255, 0.2);
        }
      `}</style>
    </div>
  );
}
