import {
    randomBytes,
    randomInt,
    scrypt,
    timingSafeEqual,
} from "node:crypto";
import { promisify } from "node:util";

const deriveKey = promisify(scrypt);

//==== GENERATE ACCESS TOKEN ====//

export function generateAccessToken(): string {
    return randomBytes(24).toString("base64url");
}

//==== GENERATE PIN ====//

export function generatePin(): string {
    return randomInt(0, 1_000_000)
        .toString()
        .padStart(6, "0");
}

//==== HASH PIN ====//

export async function hashPin(pin: string): Promise<string> {
    const salt = randomBytes(16).toString("hex");
    const hash = await deriveKey(pin, salt, 64) as Buffer;

    return `${salt}:${hash.toString("hex")}`;
}

//==== VERIFY PIN ====//

export async function verifyPin(
    pin: string,
    storedHash: string
): Promise<boolean> {
    if (!/^\d{6}$/.test(pin)) return false;

    const [salt, hash] = storedHash.split(":");

    if (!salt || !hash) return false;

    const calculated = await deriveKey(pin, salt, 64) as Buffer;
    const expected = Buffer.from(hash, "hex");

    return calculated.length === expected.length &&
        timingSafeEqual(calculated, expected);
}