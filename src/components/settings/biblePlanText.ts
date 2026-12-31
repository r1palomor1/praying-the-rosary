import type { Language } from '../../types';
import type { BiblePlanId } from '../../utils/biblePlans';

export const biblePlanText = {
    en: {
        title: 'Bible in a Year plan',
        choose: 'Choose a plan',
        both: 'Both plans read the Bible in 365 days, about 16 minutes a day. What you read counts in both, and you can switch back at any time.',
        plans: {
            first: { name: 'The story of salvation', about: 'The plan this app has always had. The Gospels come at four times of the year.' },
            'gospel-2027': { name: 'A Gospel every day', about: 'New for 2027. The same until January 9, then a Gospel every day. It goes with Lent, Easter, Advent and Christmas.' },
        },
        otherStart: (start: string, date: string) => `This plan is made for a start on ${start}. Yours is ${date}, so the readings of the feasts come on other days.`,
        noStart: (start: string) => `This plan is made for a start on ${start}. You have no start date yet.`,
        full: "There is not enough room in this app's storage. Nothing was changed.",
    },
    es: {
        title: 'Plan de la Biblia en un Año',
        choose: 'Elige un plan',
        both: 'Los dos planes leen la Biblia en 365 días, unos 16 minutos al día. Lo que lees cuenta en los dos, y puedes volver al otro cuando quieras.',
        plans: {
            first: { name: 'La historia de la salvación', about: 'El plan que esta app siempre ha tenido. Los Evangelios llegan en cuatro momentos del año.' },
            'gospel-2027': { name: 'Un Evangelio cada día', about: 'Nuevo para 2027. Igual hasta el 9 de enero, y después un Evangelio cada día. Va con la Cuaresma, la Pascua, el Adviento y la Navidad.' },
        },
        otherStart: (start: string, date: string) => `Este plan está hecho para empezar el ${start}. Tú empezaste el ${date}, así que las lecturas de las fiestas caen en otros días.`,
        noStart: (start: string) => `Este plan está hecho para empezar el ${start}. Todavía no tienes fecha de inicio.`,
        full: 'No hay suficiente espacio en el almacenamiento de esta app. No se cambió nada.',
    },
};

export const biblePlanName = (plan: BiblePlanId, language: Language) => biblePlanText[language].plans[plan].name;
