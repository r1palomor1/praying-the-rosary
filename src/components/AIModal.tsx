import { Sparkles } from 'lucide-react';
import { AIChatWindow } from './AIChatWindow';
import { Sheet } from './ui/Sheet';
import './AIModal.css';

interface AIModalProps {
  isOpen: boolean;
  onClose: () => void;
  contextStr?: string; // made optional
  topicName?: string; // made optional
  source?: string;
  language?: string;
  startTab?: 'chat' | 'saved';
}

export function AIModal({ isOpen, onClose, contextStr = '', topicName = '', source = 'Daily Readings', language = 'en', startTab = 'chat' }: AIModalProps) {
  if (!isOpen) return null;

  const initialGreeting = topicName && topicName !== 'General'
    ? (language === 'es'
      ? `He leído la lectura de: ${topicName}. ¿Sobre qué te gustaría reflexionar o hacer una pregunta?`
      : `I have read the section for: ${topicName}. What would you like to reflect on or ask a question about?`)
    : (language === 'es'
      ? '¿Sobre qué te gustaría reflexionar o hacer una pregunta?'
      : 'What would you like to reflect on or ask a question about?');

  return (
    <Sheet
      height="tall"
      accent="gold"
      className="ai-modal"
      title={<><Sparkles size={20} color="var(--accent-text)" aria-hidden="true" />{language === 'es' ? 'Compañero IA' : 'AI Companion'}</>}
      closeLabel={language === 'es' ? 'Cerrar' : 'Close'}
      onClose={onClose}
    >
      <AIChatWindow
        contextStr={contextStr}
        topicName={topicName}
        source={source}
        language={language}
        initialMessage={initialGreeting}
        startTab={startTab}
      />
    </Sheet>
  );
}
