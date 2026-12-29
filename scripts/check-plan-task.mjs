// Calls the deployed function once. Use a test account. Run from the project folder.
import { readFileSync } from "node:fs";
import { createInterface } from "node:readline/promises";

const { supabaseUrl: url, supabaseAnonKey: key } = JSON.parse(readFileSync("app.json", "utf8")).expo.extra;
const call = (path, body, token) => fetch(url + path, {
    method: "POST",
    headers: { apikey: key, "Content-Type": "application/json", ...(token && { Authorization: `Bearer ${token}` }) },
    body: JSON.stringify(body),
});
const task = {
    title: "read short notes of JS", subjects: [
        { id: "college", title: "College", start: "09:00", end: "17:00" },
        { id: "cloud", title: "Cloud computing", start: "19:00", end: "20:00" },
        { id: "apt", title: "Aptitude", start: "22:00", end: "23:00" },
    ]
};

console.log("Without login (expect 401):", (await call("/functions/v1/plan-task", task)).status);

const ask = createInterface({ input: process.stdin, output: process.stdout });
const email = await ask.question("Test account email: ");
const password = await ask.question("Password (it will show on screen): ");
ask.close();

const login = await (await call("/auth/v1/token?grant_type=password", { email, password })).json();
if (!login.access_token) throw new Error("Login failed");
const res = await call("/functions/v1/plan-task", task, login.access_token);
console.log("Logged in (expect 200):", res.status, JSON.stringify(await res.json(), null, 2));