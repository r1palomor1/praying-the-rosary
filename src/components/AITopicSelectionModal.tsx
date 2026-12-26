import { Sparkles, ChevronRight, MessageCircle, Bookmark, Book, BookOpenText, MessageSquareQuote } from 'lucide-react';
import { Button } from './ui/Button';
import { Dialog } from './ui/Dialog';
import { Icon } from './ui/Icon';
import './AITopicSelectionModal.css';

export interface TopicOption {
  id: string;
  type: 'section' | 'chapter' | 'general' | 'divider';
  title: string;
  subtitle?: string;
  topicName: string;
  contextStr: string;
  source: string;
  previewText?: string;
  iconType?: 'book' | 'reading' | 'chat';
  eyebrow?: string;
  eyebrowHighlight?: string;
}

interface AITopicSelectionModalProps {
  isOpen: boolean;
  onClose: () => void;
  options: TopicOption[];
  onSelect: (option: TopicOption) => void;
  onOpenChat?: () => void;
  onOpenSaved?: () => void;
  language: string;
}

export function AITopicSelectionModal({ isOpen, onClose, options, onSelect, onOpenChat, onOpenSaved, language }: AITopicSelectionModalProps) {
  if (!isOpen) return null;

  const renderIcon = (type?: string) => {
    switch (type) {
      case 'book':
        return <Book size={20} />;
      case 'reading':
        return <BookOpenText size={20} />;
      case 'chat':
      default:
        return <MessageSquareQuote size={20} />;
    }
  };

  return (
    <Dialog
      accent="gold"
      className="ai-topic-modal"
      title={<><Sparkles size={20} color="var(--accent-text)" aria-hidden="true" />{language === 'es' ? 'Compañero IA' : 'AI Companion'}</>}
      closeLabel={language === 'es' ? 'Cerrar' : 'Close'}
      onClose={onClose}
      footer={(onOpenChat || onOpenSaved) && (
        <>
          {onOpenChat && (
            <Button look="secondary" onClick={onOpenChat}>
              <MessageCircle size={18} aria-hidden="true" />
              {language === 'es' ? 'Ir al Chat' : 'Go to Chat'}
            </Button>
          )}
          {onOpenSaved && (
            <Button look="secondary" onClick={onOpenSaved}>
              <Bookmark size={18} aria-hidden="true" />
              {language === 'es' ? 'Ver Guardados' : 'View Saved'}
            </Button>
          )}
        </>
      )}
    >
      <h3 className="ai-topic-prompt">
        {language === 'es' ? '¿Sobre qué te gustaría reflexionar o discutir?' : 'What would you like to reflect or discuss?'}
      </h3>

      <div className="ai-topic-list">
        {options.map((opt) => (
          opt.type === 'divider' ? (
            <div key={opt.id} className="ai-topic-divider">
              <Icon name="church" size="1.1rem" />
            </div>
          ) : (
            <button
              key={opt.id}
              type="button"
              className={`ai-topic-card ${opt.type === 'section' ? 'section-card' : ''}`}
              onClick={() => onSelect(opt)}
            >
              <span className="ai-topic-card-icon">
                {renderIcon(opt.iconType)}
              </span>
              <span className="ai-topic-card-content">
                {opt.eyebrow && (
                  <span className="ai-topic-card-eyebrow">
                    {opt.eyebrow}
                    {opt.eyebrowHighlight && <> <span aria-hidden="true">•</span> <strong>{opt.eyebrowHighlight}</strong></>}
                  </span>
                )}
                <span className="ai-topic-card-title">
                  {opt.title} {opt.subtitle ? ` | ${opt.subtitle}` : ''}
                </span>
                {opt.previewText && (
                  <span className="ai-topic-card-preview">
                    "{opt.previewText}"
                  </span>
                )}
              </span>
              <ChevronRight className="ai-topic-card-arrow" size={20} aria-hidden="true" />
            </button>
          )
        ))}
      </div>
    </Dialog>
  );
}
