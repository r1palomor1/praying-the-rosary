import React, { createContext, useContext, useState, useEffect, type ReactNode } from 'react';
import { subscribeToData } from '../data-safety/dataEvents';
import { ApiError, apiPost, type ApiProblem } from '../services/apiClient';
import type { Turn } from '../utils/aiConversation';

interface Question {
  mysteryName?: string;
  /** What the app itself says about a mystery. Never a text of the readings or of the Popes. */
  contextStr?: string;
  language: string;
  userPrompt: string;
  /** Where it was asked, as in the saved reflections. */
  source: string;
  /** The last questions and answers, so that the next one is understood. */
  history: Turn[];
  /** The day of the person, as YYYY-MM-DD. */
  date: string;
}
/** An answer, or what went wrong. After too many questions, `waitMs` says how long until the next one. */
type Reply = { response: string } | { error: ApiProblem; waitMs?: number };

interface AIContextType {
  aiEnabled: boolean;
  setAiEnabled: (enabled: boolean) => void;
  sendMessage: (question: Question) => Promise<Reply>;
}

const AIContext = createContext<AIContextType | undefined>(undefined);

export const AIProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [aiEnabled, setAiEnabledState] = useState<boolean>(true);

  // Load initial settings, and read them again after an import, its undo or a restore
  useEffect(() => {
    const readStored = () => {
      const savedSettings = localStorage.getItem('rosary_ai_settings');
      if (savedSettings) {
        try {
          const { enabled } = JSON.parse(savedSettings);
          setAiEnabledState(enabled);
        } catch (e) {
          console.error('Failed to parse AI settings', e);
        }
      } else {
        setAiEnabledState(true);
      }
    };
    readStored();
    return subscribeToData(['ai'], readStored);
  }, []);

  const setAiEnabled = (enabled: boolean) => {
    setAiEnabledState(enabled);
    localStorage.setItem('rosary_ai_settings', JSON.stringify({ enabled }));
  };

  const sendMessage = async (question: Question): Promise<Reply> => {
    if (!aiEnabled) return { error: 'unavailable' };
    try {
      const { response } = await apiPost<{ response?: string }>('ai-chat', question);
      return response ? { response } : { error: 'unavailable' };
    } catch (error) {
      return error instanceof ApiError ? { error: error.kind, waitMs: error.waitMs } : { error: 'unavailable' };
    }
  };

    return (
      <AIContext.Provider value={{ aiEnabled, setAiEnabled, sendMessage }}>
        {children}
      </AIContext.Provider>
    );
};

export const useAI = () => {
  const context = useContext(AIContext);
  if (context === undefined) {
    throw new Error('useAI must be used within an AIProvider');
  }
  return context;
};
