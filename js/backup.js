const DATABASE_NAME = "higgin-move";
const STORE_NAMES = ["routines", "workouts", "tracking", "settings"];
const BACKUP_FORMAT = "higgin-move-personal-data";
const BACKUP_VERSION = 1;
const MAX_IMPORT_BYTES = 50 * 1024 * 1024;

function openExistingDatabase() {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(DATABASE_NAME);

        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(
            request.error || new Error("Could not open the local database.")
        );
        request.onblocked = () => reject(
            new Error("Database access is blocked by another open app tab.")
        );
    });
}

export async function createBackup() {
    const db = await openExistingDatabase();

    try {
        const stores = {};

        await new Promise((resolve, reject) => {
            const transaction = db.transaction(STORE_NAMES, "readonly");

            STORE_NAMES.forEach(name => {
                const request = transaction.objectStore(name).getAll();
                request.onsuccess = () => {
                    stores[name] = request.result;
                };
            });

            transaction.oncomplete = resolve;
            transaction.onerror = () => reject(
                transaction.error || new Error("Could not read the database.")
            );
            transaction.onabort = () => reject(
                transaction.error || new Error("The backup read was cancelled.")
            );
        });

        return {
            format: BACKUP_FORMAT,
            version: BACKUP_VERSION,
            application: "Higgin Move",
            exportedAt: new Date().toISOString(),
            stores
        };
    } finally {
        db.close();
    }
}

function validateBackup(data) {
    if (!data || typeof data !== "object" || Array.isArray(data)) {
        throw new Error("This is not a valid Higgin Move backup.");
    }

    if (data.format !== BACKUP_FORMAT || data.version !== BACKUP_VERSION) {
        throw new Error("This backup format or version is not supported.");
    }

    if (!data.stores || typeof data.stores !== "object") {
        throw new Error("The backup is missing its personal-data stores.");
    }

    for (const name of STORE_NAMES) {
        if (!Array.isArray(data.stores[name])) {
            throw new Error(`The ${name} store is missing or invalid.`);
        }
    }

    const checks = [
        ["routines", "id"],
        ["workouts", "id"],
        ["tracking", "id"],
        ["settings", "key"]
    ];

    for (const [storeName, keyName] of checks) {
        const seen = new Set();

        for (const record of data.stores[storeName]) {
            if (!record || typeof record !== "object" || Array.isArray(record)) {
                throw new Error(`Invalid record in ${storeName}.`);
            }

            const key = record[keyName];

            if (typeof key !== "string" || !key.trim()) {
                throw new Error(`A ${storeName} record has no valid ${keyName}.`);
            }

            if (seen.has(key)) {
                throw new Error(`Duplicate ${keyName} in ${storeName}.`);
            }

            seen.add(key);
        }
    }

    for (const routine of data.stores.routines) {
        if (typeof routine.name !== "string" ||
            !Array.isArray(routine.exercises)) {
            throw new Error("A routine has an invalid structure.");
        }
    }

    for (const workout of data.stores.workouts) {
        if (!Array.isArray(workout.exercises)) {
            throw new Error("A workout has an invalid exercise list.");
        }
    }

    if (!data.stores.routines.some(
        routine => routine.id === "my-overall-routine"
    )) {
        throw new Error("The required overall routine is missing.");
    }

    return data.stores;
}

export async function restoreBackup(jsonText, options = {}) {
    if (typeof jsonText !== "string" || !jsonText.length) {
        throw new Error("The selected backup file is empty.");
    }

    if (new Blob([jsonText]).size > MAX_IMPORT_BYTES) {
        throw new Error("The backup exceeds the 50 MB import limit.");
    }

    let parsed;

    try {
        parsed = JSON.parse(jsonText);
    } catch {
        throw new Error("The selected file is not valid JSON.");
    }

    const validated = validateBackup(parsed);

    const stores = Object.fromEntries(
        STORE_NAMES.map(name => [name, [...validated[name]]])
    );

    if (options.includeActiveWorkout === false) {
        stores.settings = stores.settings.filter(
            record => record.key !== "activeWorkout"
        );
    }

    const db = await openExistingDatabase();

    try {
        await new Promise((resolve, reject) => {
            let transaction;

            try {
                transaction = db.transaction(STORE_NAMES, "readwrite");

                STORE_NAMES.forEach(name => {
                    const store = transaction.objectStore(name);
                    store.clear();
                    stores[name].forEach(record => store.put(record));
                });
            } catch (error) {
                if (transaction) {
                    try {
                        transaction.abort();
                    } catch {
                        // Transaction may already have aborted.
                    }
                }
                reject(error);
                return;
            }

            transaction.oncomplete = resolve;
            transaction.onerror = () => reject(
                transaction.error || new Error("The restore transaction failed.")
            );
            transaction.onabort = () => reject(
                transaction.error || new Error(
                    "Restore cancelled. Existing data was retained."
                )
            );
        });
    } finally {
        db.close();
    }

    return Object.fromEntries(
        STORE_NAMES.map(name => [name, stores[name].length])
    );
}

export function inspectBackup(jsonText) {
    if (typeof jsonText !== "string" || !jsonText.length) {
        throw new Error("The selected backup file is empty.");
    }

    if (new Blob([jsonText]).size > MAX_IMPORT_BYTES) {
        throw new Error("The backup exceeds the 50 MB import limit.");
    }

    let parsed;

    try {
        parsed = JSON.parse(jsonText);
    } catch {
        throw new Error("The selected file is not valid JSON.");
    }

    const stores = validateBackup(parsed);

    return {
        exportedAt: parsed.exportedAt || "Unknown",
        counts: Object.fromEntries(
            STORE_NAMES.map(name => [name, stores[name].length])
        ),
        hasActiveWorkout: stores.settings.some(
            record => record.key === "activeWorkout"
        )
    };
}
