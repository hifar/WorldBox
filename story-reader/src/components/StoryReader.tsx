"use client";

import React, { useState, useRef, useEffect, useCallback } from "react";

interface SpeechVoice {
  voice: SpeechSynthesisVoice;
  label: string;
}

export default function StoryReader() {
  const [text, setText] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string>("");
  const [isDragOver, setIsDragOver] = useState<boolean>(false);
  const [fileName, setFileName] = useState<string>("");

  // TTS state
  const [voices, setVoices] = useState<SpeechVoice[]>([]);
  const [selectedVoiceIndex, setSelectedVoiceIndex] = useState<number>(0);
  const [rate, setRate] = useState<number>(1);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [currentSentenceIndex, setCurrentSentenceIndex] = useState<number>(-1);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const sentencesRef = useRef<string[]>([]);
  const currentIndexRef = useRef<number>(0);
  const readerRef = useRef<HTMLDivElement>(null);

  const loadVoices = useCallback(() => {
    const allVoices = window.speechSynthesis.getVoices();
    const chineseVoices = allVoices.filter(
      (v) => v.lang.startsWith("zh") || v.lang.startsWith("cmn")
    );
    const voiceList = (chineseVoices.length > 0 ? chineseVoices : allVoices).map(
      (v) => ({
        voice: v,
        label: `${v.name} (${v.lang})`,
      })
    );
    setVoices(voiceList);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    loadVoices();
    window.speechSynthesis.onvoiceschanged = loadVoices;
    return () => {
      window.speechSynthesis.cancel();
    };
  }, [loadVoices]);

  const splitIntoSentences = (t: string): string[] => {
    return t
      .split(/(?<=[。！？\.\!\?])\s*/)
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
  };

  const speakSentence = useCallback(
    (sentences: string[], index: number) => {
      if (index >= sentences.length) {
        setIsPlaying(false);
        setIsPaused(false);
        setCurrentSentenceIndex(-1);
        currentIndexRef.current = 0;
        return;
      }

      const utterance = new SpeechSynthesisUtterance(sentences[index]);
      utterance.rate = rate;

      if (voices.length > 0 && voices[selectedVoiceIndex]) {
        utterance.voice = voices[selectedVoiceIndex].voice;
        utterance.lang = voices[selectedVoiceIndex].voice.lang;
      } else {
        utterance.lang = "zh-CN";
      }

      utterance.onstart = () => {
        setCurrentSentenceIndex(index);
        currentIndexRef.current = index;
      };

      utterance.onend = () => {
        speakSentence(sentences, index + 1);
      };

      utterance.onerror = (e) => {
        if (e.error !== "interrupted" && e.error !== "canceled") {
          console.error("Speech error:", e.error);
        }
      };

      utteranceRef.current = utterance;
      window.speechSynthesis.speak(utterance);
    },
    [rate, voices, selectedVoiceIndex]
  );

  const handlePlay = () => {
    if (!text) return;

    if (isPaused) {
      window.speechSynthesis.resume();
      setIsPlaying(true);
      setIsPaused(false);
      return;
    }

    window.speechSynthesis.cancel();
    const sentences = splitIntoSentences(text);
    sentencesRef.current = sentences;
    setIsPlaying(true);
    setIsPaused(false);
    speakSentence(sentences, 0);
  };

  const handlePause = () => {
    window.speechSynthesis.pause();
    setIsPlaying(false);
    setIsPaused(true);
  };

  const handleStop = () => {
    window.speechSynthesis.cancel();
    setIsPlaying(false);
    setIsPaused(false);
    setCurrentSentenceIndex(-1);
    currentIndexRef.current = 0;
  };

  const handleFileUpload = async (file: File) => {
    if (!file) return;

    const ext = file.name.split(".").pop()?.toLowerCase();
    if (ext !== "pdf" && ext !== "txt") {
      setError("仅支持 PDF 和 TXT 文件 / Only PDF and TXT files are supported");
      return;
    }

    setLoading(true);
    setError("");
    setText("");
    setFileName(file.name);
    handleStop();

    try {
      const formData = new FormData();
      formData.append("file", file);

      const res = await fetch("/api/extract", {
        method: "POST",
        body: formData,
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "提取失败 / Extraction failed");
      }

      const data = await res.json();
      setText(data.text);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "上传失败 / Upload failed");
    } finally {
      setLoading(false);
    }
  };

  const handleDragOver = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (!isDragOver) setIsDragOver(true);
  }, [isDragOver]);

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(false);
    const file = e.dataTransfer.files[0];
    if (file) handleFileUpload(file);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) handleFileUpload(file);
  };

  const renderedText = () => {
    if (!text) return null;
    const sentences = splitIntoSentences(text);
    return sentences.map((sentence, i) => (
      <span
        key={i}
        className={`transition-colors duration-300 ${
          i === currentSentenceIndex
            ? "bg-yellow-200 text-yellow-900 rounded px-0.5"
            : ""
        }`}
      >
        {sentence}{" "}
      </span>
    ));
  };

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      {/* Header */}
      <div className="text-center mb-8">
        <h1 className="text-3xl font-bold text-gray-800 mb-2">
          📖 Story Reader
        </h1>
        <p className="text-gray-500 text-sm">故事阅读器 · 支持中文朗读</p>
      </div>

      {/* Upload Area */}
      <div
        className={`border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-colors mb-6 ${
          isDragOver
            ? "border-blue-400 bg-blue-50"
            : "border-gray-300 bg-white hover:border-blue-300 hover:bg-gray-50"
        }`}
        onDragOver={handleDragOver}
        onDragLeave={() => setIsDragOver(false)}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,.txt"
          className="hidden"
          onChange={handleFileChange}
        />
        {loading ? (
          <div className="flex flex-col items-center gap-3">
            <div className="w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full animate-spin" />
            <p className="text-gray-500">正在提取文本…</p>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2">
            <span className="text-4xl">📄</span>
            <p className="text-gray-600 font-medium">
              拖拽文件到此处，或点击上传
            </p>
            <p className="text-gray-400 text-sm">支持 PDF · TXT</p>
            {fileName && (
              <p className="text-blue-500 text-sm mt-1">已选: {fileName}</p>
            )}
          </div>
        )}
      </div>

      {/* Error */}
      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg px-4 py-3 mb-6 text-sm">
          ⚠️ {error}
        </div>
      )}

      {/* TTS Controls */}
      {text && (
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-4 mb-6">
          <div className="flex flex-wrap items-center gap-3">
            {/* Play/Pause/Stop */}
            <div className="flex gap-2">
              <button
                onClick={isPlaying ? handlePause : handlePlay}
                className="flex items-center gap-1.5 px-4 py-2 bg-blue-500 hover:bg-blue-600 text-white rounded-lg text-sm font-medium transition-colors"
              >
                {isPlaying ? "⏸ 暂停" : isPaused ? "▶ 继续" : "▶ 播放"}
              </button>
              <button
                onClick={handleStop}
                disabled={!isPlaying && !isPaused}
                className="flex items-center gap-1.5 px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg text-sm font-medium transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
              >
                ⏹ 停止
              </button>
            </div>

            {/* Rate */}
            <div className="flex items-center gap-2 text-sm text-gray-600">
              <label className="whitespace-nowrap">速度:</label>
              <select
                value={rate}
                onChange={(e) => setRate(parseFloat(e.target.value))}
                className="border border-gray-300 rounded-lg px-2 py-1.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-300"
              >
                <option value="0.5">0.5x</option>
                <option value="0.75">0.75x</option>
                <option value="1">1x</option>
                <option value="1.25">1.25x</option>
                <option value="1.5">1.5x</option>
                <option value="2">2x</option>
              </select>
            </div>

            {/* Voice */}
            {voices.length > 0 && (
              <div className="flex items-center gap-2 text-sm text-gray-600 flex-1 min-w-0">
                <label className="whitespace-nowrap">声音:</label>
                <select
                  value={selectedVoiceIndex}
                  onChange={(e) => setSelectedVoiceIndex(parseInt(e.target.value))}
                  className="border border-gray-300 rounded-lg px-2 py-1.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-300 flex-1 min-w-0 truncate"
                >
                  {voices.map((v, i) => (
                    <option key={i} value={i}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {isPlaying && (
            <p className="text-xs text-blue-500 mt-2">🔊 正在朗读…</p>
          )}
          {isPaused && (
            <p className="text-xs text-gray-400 mt-2">⏸ 已暂停</p>
          )}
        </div>
      )}

      {/* Reader Area */}
      {text && (
        <div
          ref={readerRef}
          className="reader-area bg-white rounded-xl shadow-sm border border-gray-200 p-6 max-h-[60vh] overflow-y-auto"
        >
          <p className="text-gray-800 leading-relaxed text-base whitespace-pre-wrap">
            {renderedText()}
          </p>
        </div>
      )}
    </div>
  );
}
