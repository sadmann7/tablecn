const DEFAULT_ALPHABET =
  "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";

const UINT32_RANGE = 2 ** 32;
const MAX_BATCH_SIZE = 16_384;

interface GenerateIdOptions {
  alphabet?: string;
  length?: number;
}

export function generateId(
  prefixOrOptions?: string | GenerateIdOptions,
  inputOptions: GenerateIdOptions = {},
): string {
  const prefix =
    typeof prefixOrOptions === "string" ? prefixOrOptions : undefined;
  const options =
    typeof prefixOrOptions === "object" ? prefixOrOptions : inputOptions;

  const { alphabet = DEFAULT_ALPHABET, length = 12 } = options;

  if (alphabet.length === 0) {
    throw new RangeError("generateId needs a non-empty alphabet.");
  }

  if (!Number.isSafeInteger(length) || length < 0) {
    throw new RangeError("generateId needs a non-negative integer length.");
  }

  const id = getRandomString(alphabet, length);

  return prefix ? `${prefix}_${id}` : id;
}

function getRandomString(alphabet: string, length: number): string {
  const unbiasedLimit = UINT32_RANGE - (UINT32_RANGE % alphabet.length);
  let result = "";
  let count = 0;

  while (count < length) {
    const values = crypto.getRandomValues(
      new Uint32Array(Math.min(length - count, MAX_BATCH_SIZE)),
    );

    for (const value of values) {
      if (value < unbiasedLimit) {
        result += alphabet[value % alphabet.length];
        count++;
      }
    }
  }

  return result;
}
