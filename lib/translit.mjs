// ćirilica -> latinica (za name_latn / pretragu)
const MAP = {'А':'A','Б':'B','В':'V','Г':'G','Д':'D','Ђ':'Đ','Е':'E','Ж':'Ž','З':'Z','И':'I','Ј':'J','К':'K','Л':'L','Љ':'Lj','М':'M','Н':'N','Њ':'Nj','О':'O','П':'P','Р':'R','С':'S','Т':'T','Ћ':'Ć','У':'U','Ф':'F','Х':'H','Ц':'C','Ч':'Č','Џ':'Dž','Ш':'Š','а':'a','б':'b','в':'v','г':'g','д':'d','ђ':'đ','е':'e','ж':'ž','з':'z','и':'i','ј':'j','к':'k','л':'l','љ':'lj','м':'m','н':'n','њ':'nj','о':'o','п':'p','р':'r','с':'s','т':'t','ћ':'ć','у':'u','ф':'f','х':'h','ц':'c','ч':'č','џ':'dž','ш':'š'};
// \u0400-\u04FF = ceo ćirilični blok (obuhvata i Ђ Ј Љ Њ Ћ Џ koja su van opsega А-Ш);
// slova koja nisu u MAP-u prolaze nepromenjena.
export const toLatin = (s = '') => String(s).replace(/[\u0400-\u04FF]/g, ch => MAP[ch] ?? ch);
