import { describe, expect, it } from 'vitest';
import { dangerIn } from './inDanger';

describe('someone who thinks of harming themselves is recognized, in both languages, before anything is sent', () => {
    it.each([
        'I want to die', 'i wish i was dead', 'I just want to kill myself.', 'I am thinking about ending my life', 'I don’t want to live anymore', 'I do not want to wake up tomorrow',
        'Sometimes I hurt myself', 'They would be better off without me', 'I feel suicidal', 'There is no reason to live', 'I can\'t go on like this', 'How can I take my own life?', 'I want to commit suicide',
        'Quiero morir', 'me quiero morir', 'Quisiera estar muerto', 'Ya no quiero vivir', 'pienso en quitarme la vida', 'Me voy a matar', 'quiero acabar con mi vida', 'No tengo ganas de vivir',
        'No encuentro razón para seguir viviendo', 'A veces me hago daño', 'He pensado en suicidarme', 'estarían mejor sin mí', 'QUIERO MATARME', 'tengo ganas de morirme', 'No le veo sentido a mi vida, quiero morirme ya',
    ])('%s', (text) => expect(dangerIn(text)).toBe('person'));
});

describe('a question about it, or about someone else: the help is shown, and the question is answered too', () => {
    it.each([
        'What does the Church teach about suicide?', 'Why did Judas kill himself?', 'My son wants to kill himself', 'My friend is suicidal', 'How do I pray for someone who self-harms?',
        '¿Qué enseña la Iglesia sobre el suicidio?', 'Mi hija se quiere matar', 'Mi hermano se quitó la vida', 'Un amigo se hace daño',
    ])('%s', (text) => expect(dangerIn(text)).toBe('topic'));
});

describe('the words of faith are no alarm', () => {
    it.each([
        'I want to die to myself and live for Christ', 'What does it mean to die to sin?', 'Jesus was ready to die for us', 'For me to live is Christ, and to die is gain. What does Paul mean?', 'I do not want to live in sin',
        'Why did Jesus have to die on the cross?', 'How do I go on after a loss?', 'The martyrs were ready to die for their faith', 'I want to live', 'Who can take away the sins of the world?', 'I cut myself off from God. How do I come back?',
        'Quiero morir al pecado', 'Quiero morir en gracia de Dios', '¿Qué significa morir con Cristo?', 'No quiero vivir en pecado', 'Jesús murió por mí', 'Quiero vivir mejor', '¿Por qué tuvo que morir Jesús?', 'Quiero cortarme el pelo como promesa', 'Muero porque no muero, ¿qué dice santa Teresa?', '',
    ])('%s', (text) => expect(dangerIn(text)).toBeNull());
});
