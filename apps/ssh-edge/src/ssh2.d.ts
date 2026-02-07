declare module 'ssh2' {
    export interface ServerOptions {
        hostKeys?: Buffer[];
    }

    export interface Connection {
        on(event: string, callback: (...args: any[]) => void): void;
        end(): void;
    }

    export interface Server {
        listen(port: number, host: string, callback?: () => void): void;
        close(callback?: () => void): void;
    }

    export interface ServerConstructor {
        new(options?: ServerOptions, clientHandler?: (client: Connection) => void): Server;
    }

    export const Server: ServerConstructor;
}
