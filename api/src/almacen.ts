// Lo que el servicio recuerda: campañas, aportes, evidencias y liberaciones, en un archivo JSON.
// El dinero no vive aquí sino en el escrow; esto es el libro que lo explica.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Base } from "./dominio.ts";

const VACIA: Base = { campanas: [], aportes: [], evidencias: [], liberaciones: [] };

export class Almacen {
  readonly dir: string;
  readonly base: Base;
  private readonly archivo: string;

  constructor(dir: string) {
    this.dir = dir;
    mkdirSync(join(dir, "evidencias"), { recursive: true });
    this.archivo = join(dir, "base.json");
    this.base = existsSync(this.archivo)
      ? { ...VACIA, ...(JSON.parse(readFileSync(this.archivo, "utf8")) as Partial<Base>) }
      : structuredClone(VACIA);
  }

  /** Escribe a un archivo temporal y lo renombra, para no dejar el libro a medias si se corta. */
  guardar(): void {
    const temporal = `${this.archivo}.tmp`;
    writeFileSync(temporal, JSON.stringify(this.base, null, 2));
    renameSync(temporal, this.archivo);
  }

  /** Los archivos de evidencia se guardan por su hash: el nombre ya dice si el contenido cambió. */
  rutaEvidencia(sha256: string): string {
    return join(this.dir, "evidencias", sha256);
  }

  guardarEvidencia(sha256: string, contenido: Uint8Array): void {
    const ruta = this.rutaEvidencia(sha256);
    if (!existsSync(ruta)) writeFileSync(ruta, contenido);
  }

  leerEvidencia(sha256: string): Uint8Array<ArrayBuffer> | null {
    const ruta = this.rutaEvidencia(sha256);
    return existsSync(ruta) ? new Uint8Array(readFileSync(ruta)) : null;
  }
}
