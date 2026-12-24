const DATABASE_NAME = "higgin-move";
const DATABASE_VERSION = 1;

let databasePromise;

export function openDatabase() {
    if (databasePromise) {
        return databasePromise;
    }

    databasePromise = new Promise((resolve, reject) => {
        if (!("indexedDB" in window)) {
            reject(new Error("This browser does not support IndexedDB."));
            return;
        }

        const request = indexedDB.open(
            DATABASE_NAME,
            DATABASE_VERSION
        );

        request.onupgradeneeded = () => {
            const db = request.result;

            if (!db.objectStoreNames.contains("routines")) {
                db.createObjectStore("routines", { keyPath: "id" });
            }

            if (!db.objectStoreNames.contains("workouts")) {
                db.createObjectStore("workouts", { keyPath: "id" });
            }

            if (!db.objectStoreNames.contains("tracking")) {
                db.createObjectStore("tracking", { keyPath: "id" });
            }

            if (!db.objectStoreNames.contains("settings")) {
                db.createObjectStore("settings", { keyPath: "key" });
            }
        };

        request.onsuccess = async () => {
            const db = request.result;

            try {
                await ensureInitialRoutine(db);
                resolve(db);
            } catch (error) {
                db.close();
                databasePromise = null;
                reject(error);
            }
        };

        request.onerror = () => {
            databasePromise = null;
            reject(request.error || new Error("Could not open local database."));
        };

        request.onblocked = () => {
            databasePromise = null;
            reject(new Error("Database upgrade is blocked by another open app tab."));
        };
    });

    return databasePromise;
}

function ensureInitialRoutine(db) {
    return new Promise((resolve, reject) => {
        const transaction = db.transaction("routines", "readwrite");
        const store = transaction.objectStore("routines");
        const countRequest = store.count();

        countRequest.onsuccess = () => {
            if (countRequest.result === 0) {
                const now = new Date().toISOString();

                store.add({
                    id: "my-overall-routine",
                    name: "My Overall Routine",
                    category: "Custom",
                    exercises: [],
                    createdAt: now,
                    updatedAt: now
                });
            }
        };

        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(
            transaction.error || new Error("Could not initialise the routine.")
        );
        transaction.onabort = () => reject(
            transaction.error || new Error("Routine initialisation was cancelled.")
        );
    });
}

export function getAllRecords(storeName) {
    return openDatabase().then(db => new Promise((resolve, reject) => {
        const transaction = db.transaction(storeName, "readonly");
        const request = transaction.objectStore(storeName).getAll();

        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(
            request.error || new Error(`Could not read ${storeName}.`)
        );
    }));
}

export function getRecord(storeName, key) {
    return openDatabase().then(db => new Promise((resolve, reject) => {
        const transaction = db.transaction(storeName, "readonly");
        const request = transaction.objectStore(storeName).get(key);

        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(
            request.error || new Error(`Could not read ${storeName}.`)
        );
    }));
}

export function putRecord(storeName, record) {
    return openDatabase().then(db => new Promise((resolve, reject) => {
        const transaction = db.transaction(storeName, "readwrite");
        transaction.objectStore(storeName).put(record);

        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(
            transaction.error || new Error(`Could not save ${storeName}.`)
        );
        transaction.onabort = () => reject(
            transaction.error || new Error(`Saving ${storeName} was cancelled.`)
        );
    }));
}

export function deleteRecord(storeName, key) {
    return openDatabase().then(db => new Promise((resolve, reject) => {
        const transaction = db.transaction(storeName, "readwrite");
        transaction.objectStore(storeName).delete(key);

        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(
            transaction.error || new Error(`Could not delete from ${storeName}.`)
        );
        transaction.onabort = () => reject(
            transaction.error || new Error(`Deleting from ${storeName} was cancelled.`)
        );
    }));
}
