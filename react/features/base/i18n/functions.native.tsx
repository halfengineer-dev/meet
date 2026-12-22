import languageDetector from './languageDetector';

export { changeLanguageBundle, translate } from './functions.any';

/**
 * Resolves the language to use once config is loaded on native.
 *
 * @param {string} defaultLanguage - Optional defaultLanguage configured on the meeting server.
 * @returns {string}
 */
export function resolveConfigLanguage(defaultLanguage?: string): string {
    try {
        const detected = languageDetector.detect();

        if (detected) {
            return detected;
        }
    } catch {
        // Ignore if LocaleDetector is unavailable outside native runtime.
    }

    return defaultLanguage || 'en';
}
