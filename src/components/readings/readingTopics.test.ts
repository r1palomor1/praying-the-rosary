import { expect, it } from 'vitest';
import type { Part } from '../../readings/parts';
import { topicOf, topicsOfDay } from './readingTopics';

const part = (id: string, title: string, citation: string, isGospel = false): Part => ({ id, title, citation, text: `Invented words of ${title}.`, alternatives: [], isGospel });
const READING = part('usccb-0', 'First Reading', 'Sirach 3:2-6, 12-14');
const GOSPEL = part('usccb-3', 'Gospel', 'Luke 2:22-40', true);
const POPES = part('reflection', 'The Words of the Popes', '');

it('the texts of the day never leave the app: the AI gets only the name of the reading', () => {
    const topics = topicsOfDay([READING, GOSPEL, POPES], 'en');
    expect(JSON.stringify(topics.map(({ topicName, source }) => [topicName, source]))).not.toContain('Invented');
    expect(JSON.stringify(topicOf(READING, [READING, GOSPEL], 'en'))).not.toContain('Invented');
    expect(topicOf(READING, [READING, GOSPEL], 'en')).toEqual({ topicName: 'First Reading (Sirach 3:2-6, 12-14)', source: 'Daily Readings' });
});

it('the words of the Popes: the AI has not read them, so the talk is about the Gospel they speak of', () => {
    expect(topicsOfDay([READING, GOSPEL, POPES], 'en').map(({ id }) => id)).toEqual(['usccb-0', 'usccb-3', 'div-general', 'general']);
    expect(topicOf(POPES, [READING, GOSPEL, POPES], 'en')).toEqual({ topicName: 'Gospel (Luke 2:22-40)', source: 'Daily Readings' });
    expect(topicOf(POPES, [POPES], 'es')).toEqual({ topicName: 'Reflexión General - Lecturas Diarias', source: 'Daily Readings' });
});
