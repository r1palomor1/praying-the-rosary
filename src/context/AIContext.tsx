import React, { createContext, useContext, useState, useEffect, type ReactNode } from 'react';
import { subscribeToData } from '../data-safety/dataEvents';
import { ApiError, apiPost } from '../services/apiClient';

interface AIContextType {
  aiEnabled: boolean;
  setAiEnabled: (enabled: boolean) => void;
  sendMessage: (payload: { mysteryName?: string; contextStr: string; language: string; userPrompt: string }) => Promise<{ response?: string; error?: string }>;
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

  const sendMessage = async (payload: { mysteryName?: string; contextStr: string; language: string; userPrompt: string }) => {
    if (!aiEnabled) {
      return { error: 'AI features are currently disabled.' };
    }

    try {
      return await apiPost<{ response?: string }>('ai-chat', payload);
    } catch (error) {
      return { error: error instanceof ApiError ? error.kind : 'unavailable' };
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
