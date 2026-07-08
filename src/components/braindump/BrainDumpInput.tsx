import { useState, useRef } from 'react';
import { Loader2, BookOpen, Mic } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { supabase } from '@/integrations/supabase/client';
import { isDictationEnabled } from '@/lib/env';

interface BrainDumpInputProps {
  isProcessing: boolean;
  activePlaybooksCount: number;
  onSubmit: (text: string, includeContext: boolean) => void;
}

export function BrainDumpInput({
  isProcessing,
  activePlaybooksCount,
  onSubmit,
}: BrainDumpInputProps) {
  const [input, setInput] = useState('');
  const [includeContext, setIncludeContext] = useState(true);
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const handleSubmit = () => {
    if (!input.trim()) return;
    onSubmit(input.trim(), includeContext);
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      chunksRef.current = [];

      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) {
          chunksRef.current.push(e.data);
        }
      };

      mediaRecorder.onstop = async () => {
        const mimeType = mediaRecorder.mimeType || 'audio/webm';
        const audioBlob = new Blob(chunksRef.current, { type: mimeType });
        await handleTranscription(audioBlob);

        // Stop all tracks
        stream.getTracks().forEach(track => track.stop());
      };

      mediaRecorder.start();
      setIsRecording(true);
    } catch (error) {
      console.error('Error accessing microphone:', error);
      alert('Could not access microphone. Please ensure you have granted permission.');
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      setIsTranscribing(true);
    }
  };

  const handleTranscription = async (audioBlob: Blob) => {
    try {
      const formData = new FormData();
      formData.append('file', audioBlob, 'audio.webm');

      const { data, error } = await supabase.functions.invoke('transcribe-audio', {
        body: formData,
      });

      if (error) throw error;

      if (data?.error) {
        console.error('Transcription API Error:', data.error);
        alert('Transcription failed. Type the dump manually and try dictation again later.');
        return;
      }

      if (data?.text) {
        setInput(prev => {
          const newText = prev ? `${prev}\n\n${data.text}` : data.text;
          return newText;
        });
      }
    } catch (error) {
      console.error('Transcription error:', error);
      alert('Failed to transcribe audio. Please try again.');
    } finally {
      setIsTranscribing(false);
    }
  };

  return (
    <div className="flex flex-1 flex-col">
      <Textarea
        value={input}
        onChange={(e) => setInput(e.target.value)}
        placeholder={`Put it all here.

What you're thinking about.
What you're avoiding.
What keeps coming back.

It doesn't need to make sense.`}
        className="min-h-[200px] flex-1 resize-none text-base md:min-h-[300px]"
        disabled={isProcessing || isTranscribing}
      />

      <div className="mt-3 flex flex-col gap-3 md:flex-row md:items-center md:justify-between md:gap-4 rounded border border-border/50 bg-card/50 px-3 py-2.5 md:mt-4">
        {/* Left Side: Context Toggle */}
        <div className="flex items-center justify-between md:justify-start gap-4">
          <div className="flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-muted-foreground" />
            <span className="text-sm">Include Context</span>
            {activePlaybooksCount > 0 && (
              <span className="hidden text-xs text-muted-foreground sm:inline">
                ({activePlaybooksCount} active)
              </span>
            )}
          </div>
          <Switch
            checked={includeContext}
            onCheckedChange={setIncludeContext}
            disabled={activePlaybooksCount === 0}
          />
        </div>

        {/* Right Side: Dictate Button */}
        {isDictationEnabled ? (
          <div className="flex items-center justify-end">
            <Button
              variant={isRecording ? "destructive" : "secondary"}
              size="sm"
              className="h-10 w-full gap-2 md:w-auto"
              onClick={isRecording ? stopRecording : startRecording}
              disabled={isProcessing || isTranscribing}
            >
              {isTranscribing ? (
                <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" />
              ) : isRecording ? (
                <>
                  <div className="h-2 w-2 animate-pulse rounded-full bg-current" />
                  <span>Stop Recording</span>
                </>
              ) : (
                <>
                  <Mic className="h-4 w-4" />
                  <span>Dictate</span>
                </>
              )}
            </Button>
          </div>
        ) : null}
      </div>

      <div className="sticky bottom-0 -mx-3 mt-3 bg-background px-3 py-3 md:static md:mx-0 md:mt-4 md:bg-transparent md:p-0">
        <Button
          className="w-full h-12 text-base md:h-10 md:text-sm"
          onClick={handleSubmit}
          disabled={isProcessing || isTranscribing || !input.trim()}
        >
          {isProcessing ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Processing...
            </>
          ) : (
            'Process'
          )}
        </Button>
      </div>
    </div>
  );
}
