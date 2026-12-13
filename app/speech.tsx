"use client";
import { useState } from "react";
import { AudioLines, Volume2, Square } from "lucide-react";
type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  onresult:
    | ((event: {
        results: {
          [index: number]: { [index: number]: { transcript: string } };
        };
      }) => void)
    | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
};
type SpeechWindow = Window & {
  SpeechRecognition?: new () => Recognition;
  webkitSpeechRecognition?: new () => Recognition;
};
export function SpeechInput({
  language,
  onText,
  onNotice,
}: {
  language: string;
  onText: (value: string) => void;
  onNotice: (value: string) => void;
}) {
  const [listening, setListening] = useState(false);
  const start = () => {
    const Speech =
      (window as SpeechWindow).SpeechRecognition ||
      (window as SpeechWindow).webkitSpeechRecognition;
    if (!Speech) {
      onNotice(
        "Speech recognition is unavailable in this browser. Type your question instead.",
      );
      return;
    }
    const recognition = new Speech();
    recognition.lang = language === "ta" ? "ta-IN" : "en-IN";
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.onresult = (event) => onText(event.results[0][0].transcript);
    recognition.onend = () => setListening(false);
    recognition.onerror = (event) => {
      setListening(false);
      onNotice(
        `Speech input stopped (${event.error}). You can type your question.`,
      );
    };
    try {
      recognition.start();
      setListening(true);
      onNotice(
        "Browser speech input is active. Your browser may use an online speech service.",
      );
    } catch {
      onNotice("Speech input could not start. You can type your question.");
    }
  };
  return (
    <button
      type="button"
      className={`speech-button ${listening ? "listening" : ""}`}
      onClick={start}
      aria-label={
        listening ? "Listening for speech" : "Use browser voice input"
      }
      disabled={listening}
    >
      <AudioLines size={18} />
    </button>
  );
}
export function SpeakButton({
  text,
  language,
}: {
  text: string;
  language: string;
}) {
  const [speaking, setSpeaking] = useState(false);
  return (
    <button
      type="button"
      className="button secondary"
      onClick={() => {
        if (!("speechSynthesis" in window)) return;
        if (speaking) {
          window.speechSynthesis.cancel();
          setSpeaking(false);
          return;
        }
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = language === "ta" ? "ta-IN" : "en-IN";
        utterance.onend = () => setSpeaking(false);
        utterance.onerror = () => setSpeaking(false);
        window.speechSynthesis.speak(utterance);
        setSpeaking(true);
      }}
    >
      {speaking ? <Square size={14} /> : <Volume2 size={15} />}
      <span>{speaking ? "Stop reading" : "Read aloud"}</span>
    </button>
  );
}
