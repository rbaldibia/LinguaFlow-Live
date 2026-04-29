import { GoogleGenAI, Modality, LiveServerMessage } from "@google/genai";

export type LiveConfig = {
  model: string;
  systemInstruction?: string;
  sourceLanguage?: string;
  targetLanguage?: string;
};

export class GeminiLiveClient {
  private ai: GoogleGenAI;
  private audioContext: AudioContext | null = null;
  private sessionPromise: Promise<any> | null = null;
  private nextAudioTime: number = 0;

  constructor(apiKey: string) {
    this.ai = new GoogleGenAI({ apiKey });
  }

  async connect(config: LiveConfig, onTranscription?: (text: string, isModel: boolean) => void) {
    this.audioContext = new AudioContext({ sampleRate: 24000 });
    this.nextAudioTime = this.audioContext.currentTime;

    const source = config.sourceLanguage || 'Auto-detect';
    const target = config.targetLanguage || 'English';

    const systemInstruction = config.systemInstruction || `
      You are a professional real-time translator. 
      SOURCE LANGUAGE: ${source}
      TARGET LANGUAGE: ${target}
      
      INSTRUCTIONS:
      1. Listen to the audio input.
      2. If SOURCE is "Auto-detect", identify the language. Otherwise, assume it is ${source}.
      3. Translate it naturally and fluently into ${target}.
      4. Respond ONLY with the translated speech. 
      5. Do not add any conversational filler or meta-talk.
      6. Maintain the original tone and emotion.
    `;

    this.sessionPromise = this.ai.live.connect({
      model: config.model || "gemini-3.1-flash-live-preview",
      callbacks: {
        onopen: () => {
          console.log("Gemini Live connected");
        },
        onmessage: async (message: LiveServerMessage) => {
          // Handle transcription if enabled
          const modelText = message.serverContent?.modelTurn?.parts?.[0]?.text;
          if (modelText && onTranscription) {
            onTranscription(modelText, true);
          }

          // Input transcription
          // @ts-ignore - The types might be slightly different in the SDK version
          const inputText = message.serverContent?.userTurn?.parts?.[0]?.text;
          if (inputText && onTranscription) {
            onTranscription(inputText, false);
          }

          // Handle audio output
          const base64Audio = message.serverContent?.modelTurn?.parts?.[0]?.inlineData?.data;
          if (base64Audio) {
            this.playPcmData(base64Audio);
          }

          if (message.serverContent?.interrupted) {
            // Stop current playback
            // (In a more advanced version, we'd manage a queue of buffers)
          }
        },
        onerror: (err) => console.error("Gemini Live Error:", err),
        onclose: () => console.log("Gemini Live closed"),
      },
      config: {
        responseModalities: [Modality.AUDIO],
        speechConfig: {
          voiceConfig: { prebuiltVoiceConfig: { voiceName: "Zephyr" } },
        },
        systemInstruction,
        // Optional: Enable transcription for UI feedback
        outputAudioTranscription: {},
        inputAudioTranscription: {},
      },
    });

    await this.sessionPromise;
    return this.sessionPromise;
  }

  async sendAudio(base64Data: string) {
    if (!this.sessionPromise) return;
    const session = await this.sessionPromise;
    session.sendRealtimeInput({
      audio: { data: base64Data, mimeType: 'audio/pcm;rate=16000' }
    });
  }

  private async playPcmData(base64Data: string) {
    if (!this.audioContext) return;

    // Convert base64 to Int16Array (Live API returns PCM 16-bit)
    const binaryString = atob(base64Data);
    const len = binaryString.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
        bytes[i] = binaryString.charCodeAt(i);
    }
    const int16Data = new Int16Array(bytes.buffer);

    // Convert Int16 to Float32 for Web Audio API
    const float32Data = new Float32Array(int16Data.length);
    for (let i = 0; i < int16Data.length; i++) {
        float32Data[i] = int16Data[i] / 32768;
    }

    const buffer = this.audioContext.createBuffer(1, float32Data.length, 24000);
    buffer.getChannelData(0).set(float32Data);

    const source = this.audioContext.createBufferSource();
    source.buffer = buffer;
    source.connect(this.audioContext.destination);
    
    // Schedule for gapless playback
    const startTime = Math.max(this.audioContext.currentTime, this.nextAudioTime);
    source.start(startTime);
    this.nextAudioTime = startTime + buffer.duration;
  }

  async disconnect() {
    if (this.sessionPromise) {
      const session = await this.sessionPromise;
      session.close();
    }
    if (this.audioContext) {
      await this.audioContext.close();
    }
  }
}
