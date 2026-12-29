import { connect, type Socket } from "node:net";

/**
 * The part of D-Bus needed to talk with KWin: method calls whose arguments are
 * all strings, and incoming calls from its scripts.
 */
export interface DBusMessage {
  type: number;
  flags: number;
  serial: number;
  replySerial?: number;
  path?: string;
  member?: string;
  errorName?: string;
  sender?: string;
  /** `null` when the body has types that are not supported here. */
  args: Array<string | number> | null;
}

export const METHOD_CALL = 1;
export const METHOD_RETURN = 2;
const ERROR = 3;
const NO_REPLY_EXPECTED = 1;
const FIELD = {
  PATH: 1,
  INTERFACE: 2,
  MEMBER: 3,
  ERROR_NAME: 4,
  REPLY_SERIAL: 5,
  DESTINATION: 6,
  SENDER: 7,
  SIGNATURE: 8,
};
const TIMEOUT_MS = 3000;

const align = (offset: number, to: number) => Math.ceil(offset / to) * to;

class Writer {
  private chunks: Buffer[] = [];
  length = 0;

  push(chunk: Buffer) {
    this.chunks.push(chunk);
    this.length += chunk.length;
  }

  pad(to: number) {
    this.push(Buffer.alloc(align(this.length, to) - this.length));
  }

  uint32(value: number) {
    this.pad(4);
    const b = Buffer.alloc(4);
    b.writeUInt32LE(value);
    this.push(b);
  }

  string(value: string) {
    const text = Buffer.from(value, "utf8");
    this.uint32(text.length);
    this.push(Buffer.concat([text, Buffer.alloc(1)]));
  }

  signature(value: string) {
    this.push(Buffer.from([value.length, ...Buffer.from(value), 0]));
  }

  toBuffer() {
    return Buffer.concat(this.chunks);
  }
}

export function encodeMessage(msg: {
  type: number;
  serial: number;
  flags?: number;
  path?: string;
  interface?: string;
  member?: string;
  destination?: string;
  replySerial?: number;
  args?: string[];
}): Buffer {
  const args = msg.args ?? [];
  const body = new Writer();
  for (const arg of args) body.string(arg);

  // The fields start at offset 16 of the message, so alignment is the same.
  const fields = new Writer();
  const field = (code: number, type: string, write: () => void) => {
    fields.pad(8);
    fields.push(Buffer.from([code]));
    fields.signature(type);
    write();
  };
  const text = (code: number, type: string, value?: string) => {
    if (value !== undefined)
      field(code, type, () => {
        fields.string(value);
      });
  };
  text(FIELD.PATH, "o", msg.path);
  text(FIELD.INTERFACE, "s", msg.interface);
  text(FIELD.MEMBER, "s", msg.member);
  text(FIELD.DESTINATION, "s", msg.destination);
  if (msg.replySerial !== undefined) {
    const { replySerial } = msg;
    field(FIELD.REPLY_SERIAL, "u", () => {
      fields.uint32(replySerial);
    });
  }
  if (args.length) {
    field(FIELD.SIGNATURE, "g", () => {
      fields.signature("s".repeat(args.length));
    });
  }

  const out = new Writer();
  out.push(Buffer.from([0x6c, msg.type, msg.flags ?? 0, 1]));
  out.uint32(body.length);
  out.uint32(msg.serial);
  out.uint32(fields.length);
  out.push(fields.toBuffer());
  out.pad(8);
  out.push(body.toBuffer());
  return out.toBuffer();
}

/** Returns `null` until the whole message has arrived. */
export function decodeMessage(
  buf: Buffer,
): { message: DBusMessage; size: number } | null {
  if (buf.length < 16) return null;
  if (buf[0] !== 0x6c) throw new Error("Unsupported D-Bus byte order");
  const fieldsEnd = 16 + buf.readUInt32LE(12);
  const bodyStart = align(fieldsEnd, 8);
  const size = bodyStart + buf.readUInt32LE(4);
  if (buf.length < size) return null;

  let pos = 16;
  const uint32 = () => {
    pos = align(pos, 4);
    pos += 4;
    return buf.readUInt32LE(pos - 4);
  };
  const string = () => {
    const length = uint32();
    pos += length + 1;
    return buf.toString("utf8", pos - length - 1, pos - 1);
  };
  const signature = () => {
    const length = buf[pos];
    pos += length + 2;
    return buf.toString("utf8", pos - length - 1, pos - 1);
  };

  const values = new Map<number, string | number>();
  while (pos < fieldsEnd) {
    pos = align(pos, 8);
    const code = buf[pos++];
    const type = signature();
    if (type === "s" || type === "o") values.set(code, string());
    else if (type === "g") values.set(code, signature());
    else if (type === "u") values.set(code, uint32());
    else throw new Error(`Unsupported D-Bus header type "${type}"`);
  }

  const types = String(values.get(FIELD.SIGNATURE) ?? "");
  let args: DBusMessage["args"] = null;
  if (/^[soiub]*$/.test(types)) {
    pos = bodyStart;
    args = [...types].map((type) =>
      type === "s" || type === "o"
        ? string()
        : type === "i"
          ? uint32() | 0
          : uint32(),
    );
  }
  return {
    size,
    message: {
      type: buf[1],
      flags: buf[2],
      serial: buf.readUInt32LE(8),
      replySerial: values.get(FIELD.REPLY_SERIAL) as number | undefined,
      path: values.get(FIELD.PATH) as string | undefined,
      member: values.get(FIELD.MEMBER) as string | undefined,
      errorName: values.get(FIELD.ERROR_NAME) as string | undefined,
      sender: values.get(FIELD.SENDER) as string | undefined,
      args,
    },
  };
}

export function socketPath(address: string): string | null {
  for (const entry of address.split(";")) {
    const match = /^unix:(?:.*,)?(path|abstract)=([^,]+)/.exec(entry);
    if (!match) continue;
    const value = decodeURIComponent(match[2]);
    return match[1] === "abstract" ? `\0${value}` : value;
  }
  return null;
}

export class DBusConnection {
  /** Unique name of this connection, where scripts send their calls. */
  name = "";
  onCall: (message: DBusMessage) => void = () => {};
  onClose: () => void = () => {};

  private serial = 0;
  private received: Buffer = Buffer.alloc(0);
  private pending = new Map<
    number,
    { resolve: (args: DBusMessage["args"]) => void; reject: (e: Error) => void }
  >();

  private socket: Socket;

  private constructor(socket: Socket) {
    this.socket = socket;
  }

  static async open(address: string): Promise<DBusConnection> {
    const path = socketPath(address);
    if (!path) throw new Error("No usable D-Bus session address");
    const socket = connect(path);
    const conn = new DBusConnection(socket);
    try {
      await conn.authenticate();
      const reply = await conn.call({
        destination: "org.freedesktop.DBus",
        path: "/org/freedesktop/DBus",
        interface: "org.freedesktop.DBus",
        member: "Hello",
      });
      conn.name = String(reply?.[0]);
    } catch (e) {
      socket.destroy();
      throw e;
    }
    return conn;
  }

  private async authenticate(): Promise<void> {
    await new Promise<void>((resolve, reject) => {
      const { socket } = this;
      const timer = setTimeout(() => {
        reject(new Error("D-Bus did not answer"));
      }, TIMEOUT_MS);
      const uid = Buffer.from(String(process.getuid!())).toString("hex");
      let answer = "";
      const onData = (chunk: Buffer) => {
        answer += chunk.toString("latin1");
        if (!answer.includes("\r\n")) return;
        clearTimeout(timer);
        socket.off("data", onData);
        if (!answer.startsWith("OK ")) {
          reject(new Error("D-Bus rejected the connection"));
          return;
        }
        socket.write("BEGIN\r\n");
        socket.on("data", this.handleData);
        resolve();
      };
      socket.on("data", onData);
      socket.on("error", (e) => {
        clearTimeout(timer);
        reject(e);
      });
      socket.on("close", () => {
        for (const { reject } of this.pending.values()) {
          reject(new Error("D-Bus connection closed"));
        }
        this.pending.clear();
        this.onClose();
      });
      socket.write(`\0AUTH EXTERNAL ${uid}\r\n`);
    });
  }

  async call(msg: {
    destination: string;
    path: string;
    interface: string;
    member: string;
    args?: string[];
  }): Promise<DBusMessage["args"]> {
    const serial = ++this.serial;
    return await new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(serial);
        reject(new Error(`D-Bus call ${msg.member} timed out`));
      }, TIMEOUT_MS);
      this.pending.set(serial, {
        resolve: (args) => {
          clearTimeout(timer);
          resolve(args);
        },
        reject: (e) => {
          clearTimeout(timer);
          reject(e);
        },
      });
      this.socket.write(encodeMessage({ type: METHOD_CALL, serial, ...msg }));
    });
  }

  close() {
    this.socket.end();
  }

  private handleData = (chunk: Buffer) => {
    this.received = Buffer.concat([this.received, chunk]);
    try {
      let decoded;
      while ((decoded = decodeMessage(this.received))) {
        this.received = this.received.subarray(decoded.size);
        this.handleMessage(decoded.message);
      }
    } catch {
      // The stream cannot be followed after a message that was not understood.
      this.socket.destroy();
    }
  };

  private handleMessage(message: DBusMessage) {
    if (message.type === METHOD_CALL) {
      if (!(message.flags & NO_REPLY_EXPECTED)) {
        this.socket.write(
          encodeMessage({
            type: METHOD_RETURN,
            flags: NO_REPLY_EXPECTED,
            serial: ++this.serial,
            replySerial: message.serial,
            destination: message.sender,
          }),
        );
      }
      this.onCall(message);
      return;
    }
    const request = this.pending.get(message.replySerial ?? 0);
    if (!request) return;
    this.pending.delete(message.replySerial!);
    if (message.type === ERROR) {
      request.reject(new Error(`${message.errorName}: ${message.args?.[0]}`));
    } else {
      request.resolve(message.args);
    }
  }
}
