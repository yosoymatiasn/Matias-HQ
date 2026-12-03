/** Shared ID primitive: persistence must not import the application coordinator. */
export const uid = () => crypto.randomUUID();
