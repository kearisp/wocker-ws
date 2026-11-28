import {Injectable, AppFileSystemService} from "@wocker/core";
import {X509Certificate} from "crypto";
import CliTable from "cli-table3";
import {CA_DIR, CA_CERT_FILE, CA_KEY_FILE} from "../../../env";


@Injectable()
export class CaService {
    public constructor(
        protected readonly fs: AppFileSystemService
    ) {}

    public getInfo(): CaService.Info | null {
        const certPath = `${CA_DIR}/${CA_CERT_FILE}`;

        if(!this.fs.exists(certPath)) {
            return null;
        }

        const cert = new X509Certificate(this.fs.readFile(certPath)),
              keyDetails = cert.publicKey.asymmetricKeyDetails;

        return {
            subject: cert.subject.split("\n").join(", "),
            validFrom: new Date(cert.validFrom),
            validTo: new Date(cert.validTo),
            keyType: cert.publicKey.asymmetricKeyType,
            keySize: keyDetails.modulusLength,
            curve: keyDetails.namedCurve,
            fingerprint: cert.fingerprint256,
            certPath: this.fs.path(certPath),
            hasKey: this.fs.exists(`${CA_DIR}/${CA_KEY_FILE}`)
        };
    }

    public status(): string {
        const info = this.getInfo();

        if(!info) {
            return "Root CA not found. It will be created by the first \"ws cert:generate\".";
        }

        const daysLeft = Math.floor((info.validTo.getTime() - Date.now()) / 86_400_000),
              key = info.keyType === "rsa"
                  ? `RSA ${info.keySize}`
                  : `${info.keyType.toUpperCase()}${info.curve ? ` ${info.curve}` : ""}`;

        const table = new CliTable();

        table.push(
            {"Subject": info.subject},
            {"Key": info.hasKey ? key : `${key} (private key missing)`},
            {"Valid from": info.validFrom.toISOString()},
            {"Valid to": info.validTo.toISOString()},
            {"Status": daysLeft < 0 ? "Expired" : `Valid (${daysLeft} days left)`},
            {"SHA-256": info.fingerprint},
            {"File": info.certPath}
        );

        return table.toString();
    }
}

export namespace CaService {
    export type Info = {
        subject: string;
        validFrom: Date;
        validTo: Date;
        keyType: string;
        keySize?: number;
        curve?: string;
        fingerprint: string;
        certPath: string;
        hasKey: boolean;
    };
}
