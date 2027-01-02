import React, { useState, useRef, useEffect } from 'react';
import { Send, ChevronDown, ChevronUp, Play, Square, Bookmark, BookmarkCheck, Trash2, Star } from 'lucide-react';
import { useAI } from '../context/AIContext';
import { translateTexts } from '../services/translate';
import { requestAudio, stopAudioOf } from '../audio/audioOwner';
import { lastTurns, LONGEST_QUESTION, spokenParagraphs, type ChatMessage } from '../utils/aiConversation';
import { withoutSigns } from '../utils/aiSigns';
import { helpText, ORIGINAL, pauseText, RESTING, spokenHelp } from '../utils/aiTexts';
import { dangerIn } from '../utils/inDanger';
import { localISODate } from '../utils/dates';
import { scrollToStartOf } from '../utils/scrolling';
import { saveReflection, loadReflections, deleteReflection, updateReflectionFlags, updateReflectionTranslation, deriveCategory, type SavedReflection } from '../utils/savedReflections';

import { AIHelp } from './AIHelp';
import { EmptyState } from './ui/EmptyState';
import './AIChatWindow.css';

interface Message extends ChatMessage {
  savedId?: string; // set after saving
}

interface AIChatWindowProps {
  /** What the app itself says about a mystery of the Rosary. */
  contextStr?: string;
  topicName?: string;
  source?: string;       // "Daily Readings" | "Bible in a Year" | etc.
  initialMessage?: string;
  language?: string;
  startTab?: 'chat' | 'saved';
}

type ActiveTab = 'chat' | 'saved';

export function AIChatWindow({ contextStr = '', topicName, source = 'Daily Readings', initialMessage, language = 'en', startTab = 'chat' }: AIChatWindowProps) {
  const { sendMessage, aiEnabled } = useAI();
  const lang = language === 'es' ? 'es' : 'en';
  const [activeTab, setActiveTab] = useState<ActiveTab>(startTab);
  // The greeting is there from the start. Added later, it would appear a moment after the window.
  const [messages, setMessages] = useState<Message[]>(() => initialMessage ? [{ id: 'greeting', role: 'ai', content: initialMessage }] : []);
  const [inputValue, setInputValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isGuideOpen, setIsGuideOpen] = useState(false);
  const [playingMsgId, setPlayingMsgId] = useState<string | null>(null);
  const [savedItems, setSavedItems] = useState<SavedReflection[]>(() => loadReflections());
  const [savedTab, setSavedTab] = useState<'all' | 'favorites' | 'recent'>('all');
  const [expandedCards, setExpandedCards] = useState<Set<string>>(new Set());
  const [expandedCategories, setExpandedCategories] = useState<Set<string>>(new Set());
  const [translating, setTranslating] = useState(false);
  const [isNotTranslated, setIsNotTranslated] = useState(false);

  const messagesRef = useRef<HTMLDivElement>(null);
  const guideRef = useRef<HTMLDivElement>(null);

  const localizeSource = (src: string) => {
    if (language !== 'es') return src;
    if (src === 'Daily Readings') return 'Lecturas Diarias';
    if (src === 'Bible in a Year') return 'Biblia en un Año';
    if (src === 'Rosary') return 'Rosario';
    if (src === 'Sacred Prayers') return 'Oraciones Sagradas';
    return src;
  };

  const localizeCategory = (cat: string) => {
    if (language !== 'es') return cat;
    const catMap: Record<string, string> = {
      'Reflection': 'Reflexión',
      'Scripture': 'Escritura',
      'History': 'Historia',
      'Application': 'Aplicación',
      'Catechism': 'Catecismo',
      'Rosary': 'Rosario',
      'Prayer': 'Oración',
      'Personal': 'Personal',
      'All': 'Todo'
    };
    return catMap[cat] || cat;
  };


  // The last question and what was answered, from the first line on. Help for someone in danger comes before the question
  useEffect(() => {
    const question = messages.map(({ role }) => role).lastIndexOf('user');
    if (question >= 0) scrollToStartOf(messagesRef.current?.children[messages[question + 1]?.help ? question + 1 : question]);
  }, [messages, isLoading]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (guideRef.current && !guideRef.current.contains(e.target as Node)) {
        setIsGuideOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    // Only its own speech: a Rosary or a reading may be going on
    return () => stopAudioOf('ai-chat');
  }, []);

  // Refresh saved list, reset filter, and trigger lazy translation when switching to saved tab
  useEffect(() => {
    if (activeTab === 'saved') {
      const fresh = loadReflections();
      setSavedItems(fresh);

      // What was written in the other language is translated once, when it is looked at here
      const needsTranslation = fresh.filter(r => (r.lang || 'en') !== language && !r.response_translated);
      setIsNotTranslated(false);
      if (needsTranslation.length === 0) return;

      let isLeft = false;
      setTranslating(true);
      (async () => {
        for (const item of needsTranslation) {
          const translated = await translateTexts([item.topic, item.question, item.response], item.lang === 'es' ? 'es' : 'en', lang);
          // The next one would fail too. It is tried again when this list is opened
          if (!translated) {
            if (!isLeft) setIsNotTranslated(true);
            break;
          }
          updateReflectionTranslation(item.id, { topic_translated: translated[0], question_translated: translated[1], response_translated: translated[2] });
          if (isLeft) return;
          setSavedItems(loadReflections());
        }
        if (!isLeft) setTranslating(false);
      })();
      return () => { isLeft = true; };
    }
  }, [activeTab, language, lang]);


  const PROMPTS: Record<string, Record<string, string[]>> = {
    en: {
      'Rosary': [
        'Summarize this mystery and its spiritual fruit.',
        'Explain the theological depth behind this mystery.',
        'How does Mary\'s role in this mystery bring us closer to Christ?',
        'What practical virtue can I practice based on this mystery?',
        'Give me 3 personal reflection questions for this decade.',
        'Write a short prayer meditating on this decade.',
      ],
      'default': [
        'Summarize this reading and its key highlights.',
        'Explain the historical context of this passage.',
        'Unpack any difficult passages or concepts here.',
        'How does this apply to my life today?',
        'Give me 3 reflection questions based on this reading.',
        'Give me one practical action I can take from this.',
        'How does this reading connect to the Rosary mysteries?',
        'Write a short prayer based on this reading.',
      ],
    },
    es: {
      'Rosary': [
        'Resume este misterio y su fruto espiritual.',
        'Explica la profundidad teológica detrás de este misterio.',
        '¿Cómo nos acerca a Cristo el papel de María en este misterio?',
        '¿Qué virtud práctica puedo cultivar basada en este misterio?',
        'Dame 3 preguntas de reflexión personal para esta década.',
        'Escribe una breve oración meditando en esta década.',
      ],
      'default': [
        'Resume esta lectura y sus puntos clave.',
        'Explica el contexto histórico de este pasaje.',
        'Desarrolla los pasajes o conceptos difíciles aquí.',
        '¿Cómo puedo aplicar esto en mi vida hoy?',
        'Dame 3 preguntas de reflexión basadas en esta lectura.',
        'Dame una acción práctica que pueda tomar de esto.',
        '¿Cómo se relaciona esta lectura con los misterios del Rosario?',
        'Escribe una breve oración basada en esta lectura.',
      ],
    },
  };

  const guidancePrompts: string[] = PROMPTS[lang][source] ?? PROMPTS[lang]['default'];




  const handleSelectPrompt = (prompt: string) => {
    setInputValue(prompt);
    setIsGuideOpen(false);
  };

  /** The Rosary, if it was being said, pauses, and waits for the person after the answer. */
  const speak = (text: string) => {
    const isDone = () => setPlayingMsgId(null);
    const segments = spokenParagraphs(text, lang).map((text) => ({ text, gender: 'female' as const, postPause: 400 }));
    requestAudio('ai-chat', { onLost: isDone }).speak(segments, isDone);
  };

  const handlePlayMessage = (msgId: string, text: string) => {
    if (playingMsgId === msgId) {
      stopAudioOf('ai-chat');
      setPlayingMsgId(null);
      return;
    }
    setPlayingMsgId(msgId);
    speak(text);
  };

  const handleToggleBookmark = (msg: Message | { savedId?: string }) => {
    if (!msg.savedId) return;
    const item = savedItems.find(r => r.id === msg.savedId);
    if (!item) return;

    // Toggle temporary status
    const newTempStatus = !item.isTemporary;

    updateReflectionFlags(msg.savedId, {
      isTemporary: newTempStatus,
      // If reverting to recent history, remove favorite status and restart the 48h clock
      isFavorite: newTempStatus ? false : item.isFavorite,
      ...(newTempStatus ? { timestamp: Date.now() } : {})
    });
    setSavedItems(loadReflections());
  };

  const handleToggleFavorite = (msg: Message | { savedId?: string }) => {
    if (!msg.savedId) return;
    const item = savedItems.find(r => r.id === msg.savedId);
    if (!item) return;

    const newFav = !item.isFavorite;

    if (newFav) {
      // Favoriting explicitly saves it permanently
      updateReflectionFlags(msg.savedId, { isFavorite: true, isTemporary: false });
    } else {
      // Un-favoriting leaves it in the "All Saved" (Bookmarked) state permanently
      updateReflectionFlags(msg.savedId, { isFavorite: false, isTemporary: false });
    }

    setSavedItems(loadReflections());
  };

  // No translation on manual save toggle now; it happens dynamically


  const handleDeleteSaved = (id: string) => {
    deleteReflection(id);
    setSavedItems(loadReflections());
  };

  const handlePlaySaved = (item: SavedReflection) => {
    const key = `saved-${item.id}`;
    if (playingMsgId === key) {
      stopAudioOf('ai-chat');
      setPlayingMsgId(null);
      return;
    }
    setPlayingMsgId(key);
    // Use translated content if available and current lang differs from origin
    const originLang = item.lang || 'en';
    speak(withoutSigns((originLang !== language && item.response_translated) ? item.response_translated : item.response));
  };


  const handleSend = async (forcedText?: string) => {
    const textToSubmit = forcedText || inputValue;
    if (!textToSubmit.trim() || !aiEnabled || isLoading) return;
    stopAudioOf('ai-chat');
    setPlayingMsgId(null);
    const userText = textToSubmit.trim();
    const userMsg: Message = { id: `user-${Date.now()}`, role: 'user', content: userText };
    setMessages(prev => [...prev, userMsg]);
    setInputValue('');

    // Here, before anything is sent. What someone in danger writes stays on the device, and is kept nowhere
    const help = dangerIn(userText);
    if (help) setMessages(prev => [...prev, { id: `help-${Date.now()}`, role: 'ai', content: helpText(help, lang), help }]);
    if (help === 'person') return;
    setIsLoading(true);

    const reply = await sendMessage({
      mysteryName: topicName, language, userPrompt: userText, source, history: lastTurns(messages), date: localISODate(),
      ...(source === 'Rosary' && { contextStr }),
    });
    setIsLoading(false);

    if ('error' in reply) {
      setMessages(prev => [...prev, {
        id: `ai-${Date.now()}`, role: 'ai',
        content: reply.error === 'rate_limited' ? pauseText(lang, reply.waitMs) : RESTING[lang],
        isError: true,
      }]);
    } else {
      const { response } = reply;
      // Auto-save every response as temporary implicitly
      const { category, categoryIcon } = deriveCategory(userText);
      const saved = saveReflection({
        source,
        topic: topicName || source,
        question: userText,
        category,
        categoryIcon,
        response: response,
        lang: language,
        isTemporary: true,
        isFavorite: false,
      });
      setSavedItems(loadReflections());

      setMessages(prev => [...prev, { id: `ai-${Date.now()}`, role: 'ai', content: response, savedId: saved.id }]);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); }
  };

  // Saved tab filtered list
  const filteredSaved = savedItems.filter(item => {
    if (savedTab === 'favorites') return item.isFavorite;
    if (savedTab === 'recent') return item.isTemporary;
    return !item.isTemporary; // 'all' means all permanently saved items
  });

  const groupedSaved = filteredSaved.reduce((acc, item) => {
    if (!acc[item.category]) acc[item.category] = [];
    acc[item.category].push(item);
    return acc;
  }, {} as Record<string, SavedReflection[]>);

  const renderCard = (item: SavedReflection) => {
    const originLang = item.lang || 'en';
    let topicDisplay = (originLang !== language && item.topic_translated) ? item.topic_translated : item.topic;

    if (item.source === 'Bible in a Year') {
      topicDisplay = topicDisplay.replace(/^(Day|Día)\s+\d+\s+[—\-]\s*/i, '');
    }

    const questionDisplay = (originLang !== language && item.question_translated) ? item.question_translated : item.question;
    const isExpanded = expandedCards.has(item.id);
    const isPlaying = playingMsgId === `saved-${item.id}`;

    const toggleExpand = () => setExpandedCards(prev => {
      const next = new Set(prev);
      next.has(item.id) ? next.delete(item.id) : next.add(item.id);
      return next;
    });

    return (
      <div key={item.id} className={`ai-saved-card-v2 ${isExpanded ? 'expanded' : ''}`} onClick={toggleExpand}>
        <div className="ai-saved-card-v2-header" style={{ alignItems: 'stretch' }}>
          <div className="ai-saved-card-v2-icon" style={{ background: 'transparent', width: 'auto', height: 'auto', fontSize: '1.2rem', marginLeft: '1px', marginRight: '8px' }}>
            {item.categoryIcon}
          </div>

          <div className="ai-saved-card-v2-title-area">
            <div className="ai-saved-card-v2-title">{topicDisplay}</div>
            <div className="ai-saved-card-v2-question-preview">"{questionDisplay}"</div>

            <div className="ai-saved-card-v2-actions-left" onClick={(e) => e.stopPropagation()}>
              <button
                className={`ai-action-btn ai-play-btn-v2 ${isPlaying ? 'playing' : ''}`}
                onClick={(e) => { e.stopPropagation(); handlePlaySaved(item); }}
                aria-label={language === 'es' ? 'Reproducir' : 'Play'}
              >
                {isPlaying ? <Square size={13} fill="currentColor" /> : <Play size={13} fill="currentColor" style={{ marginLeft: '2px' }} />}
              </button>
              <button
                className={`ai-action-btn ai-save-btn ${!item.isTemporary ? 'saved' : ''}`}
                onClick={(e) => { e.stopPropagation(); handleToggleBookmark({ savedId: item.id } as Message); }}
                aria-label={!item.isTemporary ? (language === 'es' ? 'Guardado' : 'Saved') : (language === 'es' ? 'Guardar reflexión' : 'Save reflection')}
                title={!item.isTemporary ? (language === 'es' ? 'Guardado' : 'Saved') : (language === 'es' ? 'Guardar reflexión' : 'Save reflection')}
              >
                {!item.isTemporary ? <BookmarkCheck size={13} /> : <Bookmark size={13} />}
              </button>
              <button
                className={`ai-action-btn ai-star-btn ${item.isFavorite ? 'saved' : ''}`}
                onClick={(e) => { e.stopPropagation(); handleToggleFavorite({ savedId: item.id } as Message); }}
                title={language === 'es' ? 'Favorito' : 'Favorite'}
              >
                <Star size={13} fill={item.isFavorite ? 'currentColor' : 'none'} color={item.isFavorite ? 'inherit' : 'currentColor'} />
              </button>
            </div>
          </div>

          <div className="ai-saved-card-v2-right-col" style={{ justifyContent: 'space-between', marginTop: '3px' }}>
            <div className="ai-saved-card-v2-date-right">
              {new Date(item.date + 'T12:00:00').toLocaleDateString(language === 'es' ? 'es-ES' : 'en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
            </div>

            <div className="ai-saved-card-v2-chevron">
              {isExpanded ? <ChevronUp size={16} color="var(--gold, #d4af37)" /> : <ChevronDown size={16} color="rgba(255,255,255,0.4)" />}
            </div>
          </div>
        </div>

        {isExpanded && (
          <div className="ai-saved-card-v2-content" onClick={e => e.stopPropagation()}>
            <div className="ai-saved-card-v2-response">
              {originLang !== language && !item.response_translated && isNotTranslated && <span className="ai-original">{ORIGINAL[lang]}</span>}
              {withoutSigns((originLang !== language && item.response_translated) ? item.response_translated : item.response)}
              {(originLang !== language && !item.response_translated && translating) && (
                <span className="ai-translating-indicator"> {language === 'es' ? '(traduciendo...)' : '(translating...)'}</span>
              )}
            </div>

            <div className="ai-saved-card-v2-footer">
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                <span className={`ai-lang-tag ai-lang-tag--${originLang}`}>{originLang.toUpperCase()}</span>
                <span style={{ fontSize: '0.75rem', color: 'rgba(255,255,255,0.4)' }}>{localizeSource(item.source)}</span>
              </div>
              <button
                className="ai-saved-card-v2-discard"
                onClick={(e) => { e.stopPropagation(); handleDeleteSaved(item.id); }}
              >
                <Trash2 size={14} />
                {language === 'es' ? 'DESCARTAR' : 'DISCARD'}
              </button>
            </div>
          </div>
        )}
      </div>
    );
  };

  // Tab labels
  const chatLabel = language === 'es' ? 'Chat' : 'Chat';
  const savedLabel = language === 'es' ? 'Guardado' : 'Saved';

  if (!aiEnabled) {
    return (
      <div className="ai-chat-container" style={{ padding: '20px', textAlign: 'center', justifyContent: 'center' }}>
        <p style={{ color: 'rgba(255,255,255,0.6)' }}>
          {language === 'es' ? 'El Compañero de IA está desactivado.' : 'AI Companion is disabled.'}
        </p>
      </div>
    );
  }

  return (
    <div className="ai-chat-container">
      {/* Tab Strip */}
      <div className="ai-tab-strip">
        <button className={`ai-tab ${activeTab === 'chat' ? 'active' : ''}`} onClick={() => setActiveTab('chat')}>
          {chatLabel}
        </button>
        <button className={`ai-tab ${activeTab === 'saved' ? 'active' : ''}`} onClick={() => setActiveTab('saved')}>
          {savedLabel}
        </button>
      </div>

      {activeTab === 'chat' ? (
        <>
          {/* Chat Messages */}
          <div className="ai-messages-list" ref={messagesRef}>
            {messages.map((msg) => {
              return (
                <div key={msg.id} className={`ai-message-wrapper ${msg.role}`}>
                  <div className={`ai-message ${msg.role} ${msg.isError ? 'quiet' : ''}`}>
                    {msg.help ? <AIHelp kind={msg.help} language={lang} /> : msg.content}
                  </div>
                  {msg.role === 'ai' && !msg.isError && (
                    <div className="ai-message-actions">
                      <button
                        className={`ai-action-btn ai-play-btn ${playingMsgId === msg.id ? 'playing' : ''}`}
                        onClick={() => handlePlayMessage(msg.id, msg.help ? spokenHelp(msg.help, lang) : msg.content)}
                        aria-label={playingMsgId === msg.id ? (language === 'es' ? 'Detener audio' : 'Stop audio') : (language === 'es' ? 'Reproducir audio' : 'Play audio')}
                      >
                        {playingMsgId === msg.id ? <Square size={14} fill="currentColor" /> : <Play size={14} fill="currentColor" style={{ marginLeft: '2px' }} />}
                      </button>
                      {!msg.help && <><button
                        className={`ai-action-btn ai-save-btn ${msg.savedId && !savedItems.find(r => r.id === msg.savedId)?.isTemporary ? 'saved' : ''}`}
                        onClick={() => handleToggleBookmark(msg)}
                        aria-label={msg.savedId && !savedItems.find(r => r.id === msg.savedId)?.isTemporary ? (language === 'es' ? 'Guardado' : 'Saved') : (language === 'es' ? 'Guardar reflexión' : 'Save reflection')}
                        title={msg.savedId && !savedItems.find(r => r.id === msg.savedId)?.isTemporary ? (language === 'es' ? 'Guardado' : 'Saved') : (language === 'es' ? 'Guardar reflexión' : 'Save reflection')}
                      >
                        {msg.savedId && !savedItems.find(r => r.id === msg.savedId)?.isTemporary ? <BookmarkCheck size={16} /> : <Bookmark size={16} />}
                      </button>
                      <button
                        className="ai-action-btn ai-star-btn"
                        onClick={() => handleToggleFavorite(msg)}
                        title={language === 'es' ? 'Favorito' : 'Favorite'}
                      >
                        <Star size={16} fill={savedItems.find(r => r.id === msg.savedId)?.isFavorite ? 'currentColor' : 'none'} color={savedItems.find(r => r.id === msg.savedId)?.isFavorite ? 'inherit' : 'currentColor'} />
                      </button></>}
                    </div>
                  )}
                </div>
              );
            })}
            {isLoading && (
              <div className="ai-loading-indicator">
                <div className="ai-loading-dot"></div>
                <div className="ai-loading-dot"></div>
                <div className="ai-loading-dot"></div>
              </div>
            )}
          </div>

          {/* Input Row */}
          <div className="ai-input-container">
            <div className="ai-guide-wrapper" ref={guideRef}>
              <button className="ai-guide-btn" onClick={() => setIsGuideOpen(prev => !prev)} disabled={isLoading}>
                <span className="ai-guide-label">{language === 'es' ? 'Guíame' : 'Guide'}</span>
                <ChevronDown size={14} className={`ai-guide-chevron ${isGuideOpen ? 'open' : ''}`} />
              </button>
              {isGuideOpen && (
                <div className="ai-guide-dropdown">
                  {guidancePrompts.map((prompt, i) => (
                    <button key={i} className="ai-guide-option" onClick={() => handleSelectPrompt(prompt)}>{prompt}</button>
                  ))}
                </div>
              )}
            </div>
            <input
              type="text"
              className="ai-chat-input"
              maxLength={LONGEST_QUESTION}
              placeholder={language === 'es' ? 'Haz una pregunta espiritual...' : 'Ask a spiritual question...'}
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              onKeyDown={handleKeyDown}
              disabled={isLoading}
            />
            <button className="ai-send-button" onClick={() => handleSend()} disabled={!inputValue.trim() || isLoading} aria-label={language === 'es' ? 'Enviar mensaje' : 'Send message'}>
              <Send size={18} />
            </button>
          </div>
        </>
      ) : (
        /* ─── Saved Tab ─── */
        <div className="ai-saved-tab">

          {/* New Header */}
          <div className="ai-saved-tab-header">
            <h2 className="ai-saved-tab-title">
              {language === 'es' ? 'Respuestas Sagradas' : 'Sacred Responses'}
            </h2>
            <p className="ai-saved-tab-subtitle">
              {language === 'es'
                ? 'Contemplaciones guiadas por IA según el intento de tu corazón'
                : 'AI-guided contemplations based on your heart\'s intent'}
            </p>
          </div>

          {/* Filter Tabs */}
          <div className="ai-saved-filter-container">
            <div className="ai-saved-filter-scroll">
              <div className="ai-saved-filter-row">
                {['All Saved', 'Favorites', 'Recent 48h history'].map((tabStr, idx) => {
                  const tabVal = ['all', 'favorites', 'recent'][idx] as 'all' | 'favorites' | 'recent';
                  const langStr = language === 'es'
                    ? ['Todo Guardado', 'Favoritos', 'Historial 48h'][idx]
                    : tabStr;

                  const count = savedItems.filter(item => {
                    if (tabVal === 'favorites') return item.isFavorite;
                    if (tabVal === 'recent') return item.isTemporary;
                    return !item.isTemporary;
                  }).length;

                  return (
                    <button
                      key={tabVal}
                      onClick={() => setSavedTab(tabVal)}
                      className={`ai-saved-filter-btn ${savedTab === tabVal ? 'active' : ''}`}
                    >
                      {langStr} ( {count} )
                    </button>
                  );
                })}
              </div>
            </div>
            {/* View Mode Toggle */}
            <div className="ai-view-toggle">
              <button
                className={`ai-view-btn ${expandedCategories.size > 0 ? 'active' : ''}`}
                onClick={() => {
                  if (expandedCategories.size > 0) {
                    setExpandedCategories(new Set());
                  } else {
                    setExpandedCategories(new Set(Object.keys(groupedSaved)));
                  }
                }}
                title={expandedCategories.size > 0 ? (language === 'es' ? 'Contraer todo' : 'Collapse all') : (language === 'es' ? 'Expandir todo' : 'Expand all')}
              >
                {expandedCategories.size > 0 ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
              </button>
            </div>
          </div>

          {filteredSaved.length === 0 ? (
            <EmptyState icon={<Bookmark size={28} aria-hidden="true" />}>
              {language === 'es'
                ? 'No hay reflexiones guardadas aún. Chatea con el compañero y guarda las respuestas que te inspiren.'
                : 'No saved reflections yet. Chat with the companion and save the responses that inspire you.'}
            </EmptyState>
          ) : (
            <div className="ai-saved-list-scroll-area">
              <div className="ai-saved-groups-layout">
                  {Object.entries(groupedSaved)
                    .sort(([catA], [catB]) => localizeCategory(catA).localeCompare(localizeCategory(catB)))
                    .map(([cat, items]) => {
                      const isGroupExpanded = expandedCategories.has(cat);
                      const toggleCategory = () => {
                        setExpandedCategories(prev => {
                          const next = new Set(prev);
                          next.has(cat) ? next.delete(cat) : next.add(cat);
                          return next;
                        });
                      };

                      const catIcon = items[0]?.categoryIcon || '📁';
                      const localCat = localizeCategory(cat);

                      return (
                        <div key={cat} className="ai-saved-group-container">
                          <div className="ai-saved-group-header" onClick={toggleCategory}>
                            <div className="ai-saved-group-title">
                              <span style={{ marginRight: '8px', fontSize: '1.2rem' }}>{catIcon}</span>
                              {localCat} ({items.length})
                            </div>
                            {isGroupExpanded ? <ChevronUp size={18} color="var(--gold, #d4af37)" /> : <ChevronDown size={18} color="rgba(255,255,255,0.4)" />}
                          </div>
                          {isGroupExpanded && (
                            <div className="ai-saved-group-content">
                              {items.map(item => renderCard(item))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
          )}
        </div>
      )}
    </div>
  );
}
