// English or Catalan: whichever comes first in the computer's own list, unless you choose one.
const system = (list) => (list || []).map((l) => l.toLowerCase().slice(0, 2)).find((l) => l === 'ca' || l === 'en') || 'en';
const langOf = (settings, sys) => (settings.lang === 'en' || settings.lang === 'ca' ? settings.lang : sys);
// In Catalan names go with an article: l'Astro, la Claude, en Nori.
const article = (name, sex) => (sex !== 'f' && sex !== 'm' ? name : /^h?[aeiouàèéíòóú]/i.test(name) ? "l'" + name : (sex === 'f' ? 'la ' : 'en ') + name);
module.exports = { system, langOf, article };
