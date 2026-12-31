/** The Bible section of an import: the current journey, past ones, and the copy from the last reset. Pure. */
import {
    addToArchive, changePlan, hasProgress, isCoveredBy, journeyWrites, missingFrom, readArchive, readJourney, toArchive, toJourney, uniteJourneys,
    JOURNEY_KEYS, RESET_COPY_KEYS, type ArchivedJourney, type BibleJourney,
} from './bibleJourney';
import { isFields } from './counts';
import { JOURNEY_ARCHIVE_KEY } from './keyRegistry';
import { itemIdentity } from './listItems';
import type { ImportChoices, ImportSummary, JourneyInfo, SectionSummary } from './mergeBackup';
import { listOf, parseStored, planList, type Changes, type Context, type SectionPlan } from './mergeLists';

const isEqual = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

const info = (journey: BibleJourney): JourneyInfo => ({ startDate: journey.start_date, days: journey.completed_days.length });

/** The same journey, as the file has it. What the file leaves out stays. */
const replaceJourney = (onDevice: BibleJourney, file: BibleJourney, device = changePlan(onDevice, file.plan)): BibleJourney => ({
    ...device,
    start_date: file.start_date || device.start_date,
    completed_days: file.completed_days.length > 0 ? file.completed_days : device.completed_days,
    completed_chapters: Object.keys(file.completed_chapters).length > 0 ? file.completed_chapters : device.completed_chapters,
    ...(file.from_day && { from_day: file.from_day }),
});

export function planBible(ctx: Context, choice: ImportChoices['bible']): SectionPlan & { archive: ArchivedJourney[]; summary: ImportSummary['bible'] } {
    const { current, data } = ctx;
    const changes: Changes = {};
    const replace = ctx.mode === 'replace';
    const archivedAt = new Date(ctx.now).toISOString();

    const device = readJourney(current);
    const file = toJourney({ start: data[JOURNEY_KEYS.start], days: data[JOURNEY_KEYS.days], chapters: data[JOURNEY_KEYS.chapters], plan: data[JOURNEY_KEYS.plan], catchUp: data[JOURNEY_KEYS.catchUp] });
    const differ = device.start_date !== '' && file.start_date !== '' && device.start_date !== file.start_date;
    const needsChoice = !replace && differ && hasProgress(file);

    const pastBefore = readArchive(current);
    let past = toArchive(data[JOURNEY_ARCHIVE_KEY]).reduce((list, journey) => addToArchive(list, journey, journey.archived_at || archivedAt), pastBefore);
    let after = device;

    if (!hasProgress(file)) {
        if (file.start_date && (device.start_date === '' || (replace && !hasProgress(device)))) after = { ...changePlan(device, hasProgress(device) ? device.plan : file.plan), start_date: file.start_date, from_day: file.from_day };
    } else if (!differ) {
        after = replace ? replaceJourney(device, file) : uniteJourneys(device, file);
    } else if (replace || choice === 'backup') {
        past = addToArchive(past, device, archivedAt);
        after = file;
    } else if (choice === 'device') {
        past = addToArchive(past, file, archivedAt);
    }

    // The current journey is not also a past one.
    const samePast = past.find((journey) => journey.start_date === after.start_date);
    if (samePast && !replace && !isCoveredBy(samePast, after)) after = uniteJourneys(after, samePast);
    if (samePast && isCoveredBy(samePast, after)) past = past.filter((journey) => journey !== samePast);

    // The copy from the last Bible reset is taken as a whole, or not at all. The other one becomes a past journey.
    const deviceCopy = readJourney(current, RESET_COPY_KEYS);
    const fileCopy = toJourney({ start: data[RESET_COPY_KEYS.start], days: data[RESET_COPY_KEYS.days], chapters: data[RESET_COPY_KEYS.chapters], plan: data[RESET_COPY_KEYS.plan] });
    if (hasProgress(fileCopy) && !isCoveredBy(fileCopy, deviceCopy)) {
        const takeCopy = replace || !hasProgress(deviceCopy);
        const madeAt = data[RESET_COPY_KEYS.timestamp];
        if (takeCopy) {
            changes[RESET_COPY_KEYS.start] = fileCopy.start_date || null;
            changes[RESET_COPY_KEYS.days] = JSON.stringify(fileCopy.completed_days);
            changes[RESET_COPY_KEYS.chapters] = JSON.stringify(fileCopy.completed_chapters);
            changes[RESET_COPY_KEYS.timestamp] = typeof madeAt === 'string' ? madeAt : null;
            changes[RESET_COPY_KEYS.plan] = fileCopy.plan ?? null;
        }
        const other = takeCopy ? deviceCopy : fileCopy;
        if (!isCoveredBy(other, after)) past = addToArchive(past, other, archivedAt);
    }

    const switched = differ && after.start_date !== device.start_date;
    if (after !== device) {
        Object.assign(changes, journeyWrites(after));
        // The same journey goes on: unfinished chapters stay where they were, and lists that say the same are not rewritten.
        if (!switched) {
            delete changes[JOURNEY_KEYS.chunks];
            if (isEqual(after.completed_days, device.completed_days)) delete changes[JOURNEY_KEYS.days];
            if (isEqual(after.completed_chapters, device.completed_chapters)) delete changes[JOURNEY_KEYS.chapters];
            if (after.plan === device.plan) delete changes[JOURNEY_KEYS.plan];
            if (after.start_date === device.start_date && after.from_day === device.from_day) delete changes[JOURNEY_KEYS.catchUp];
        }
    }
    if (!isEqual(past, pastBefore)) changes[JOURNEY_ARCHIVE_KEY] = JSON.stringify(past);

    const finishedBefore = listOf(parseStored(current.bible_completion_history));
    const finished = planList(ctx, changes, 'bible_completion_history', listOf(data.bible_completion_history).filter(isFields), 'union-bible-history');
    const finishedIds = new Set(finished.map((item) => itemIdentity(item, 'union-bible-history')));

    const lost = switched ? { days: 0, chapters: 0 } : missingFrom(device, after);
    const counts: SectionSummary = {
        device: device.completed_days.length,
        file: file.completed_days.length,
        after: after.completed_days.length,
        added: switched ? after.completed_days.length : missingFrom(after, device).days,
        lost: lost.days,
    };
    return {
        changes,
        counts,
        archive: past.filter((journey) => !pastBefore.includes(journey)),
        summary: {
            device: info(device),
            file: info(file),
            needsChoice,
            lostChapters: lost.chapters,
            lostFinished: finishedBefore.filter((item) => !finishedIds.has(itemIdentity(item, 'union-bible-history'))).length,
        },
    };
}
