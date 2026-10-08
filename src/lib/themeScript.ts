export const THEME_STORAGE_KEY = 'theme';

/**
 * Runs before first paint (inlined in <head>) so the stored theme never flashes,
 * and marks the document as JS-capable so reveal styles only apply when they can resolve.
 */
export const themeInitScript = `(function(){var d=document.documentElement;d.classList.add('js');try{var t=localStorage.getItem('${THEME_STORAGE_KEY}');if(t==='light'||t==='dark')d.dataset.theme=t}catch(e){}})()`;
