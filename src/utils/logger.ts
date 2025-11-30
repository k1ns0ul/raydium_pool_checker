export const log = (message: string, data?: any) => {
    const time = new Date().toLocaleTimeString('en-US', { hour12: false });
    if (data) {
        console.log(`[${time}] ${message}`, data);
    } else {
        console.log(`[${time}] ${message}`);
    }
};

export const logError = (message: string, error?: any) => {
    const time = new Date().toLocaleTimeString('en-US', { hour12: false });
    console.error(`[${time}] error: ${message}`, error || '');
};
