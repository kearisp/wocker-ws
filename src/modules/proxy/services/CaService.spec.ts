import {describe, it, expect, beforeAll, beforeEach, afterEach, jest} from "@jest/globals";
import {
    ApplicationContext,
    WOCKER_DATA_DIR_KEY,
    FILE_SYSTEM_DRIVER_KEY
} from "@wocker/core";
import {Test} from "@wocker/testing";
import {vol} from "memfs";
import {webcrypto} from "crypto";
import {X509CertificateGenerator} from "@peculiar/x509";
import {CaService} from "./CaService";
import {WOCKER_DATA_DIR} from "../../../env";


describe("CaService", (): void => {
    const validFrom = new Date("2026-12-04T19:55:41.000Z"),
          validTo = new Date("2036-12-01T19:55:41.000Z");

    let caCert: string,
        fingerprint: string,
        context: ApplicationContext;

    beforeAll(async (): Promise<void> => {
        const crypto = webcrypto as unknown as Crypto,
              algorithm = {
                  name: "RSASSA-PKCS1-v1_5",
                  hash: "SHA-256",
                  publicExponent: new Uint8Array([1, 0, 1]),
                  modulusLength: 2048
              };

        const keys = await crypto.subtle.generateKey(algorithm, true, ["sign", "verify"]) as CryptoKeyPair;

        const cert = await X509CertificateGenerator.createSelfSigned({
            name: "C=UA, ST=Kyiv, O=Wocker, CN=Wocker-CA",
            notBefore: validFrom,
            notAfter: validTo,
            signingAlgorithm: algorithm,
            keys
        }, crypto);

        caCert = cert.toString("pem");
        fingerprint = Buffer.from(await cert.getThumbprint("SHA-256", crypto))
            .toString("hex")
            .toUpperCase()
            .match(/../g)
            .join(":");
    });

    beforeEach(async (): Promise<void> => {
        vol.reset();

        context = await Test
            .createTestingModule({
                providers: [CaService]
            })
            .overrideProvider(WOCKER_DATA_DIR_KEY).useValue(WOCKER_DATA_DIR)
            .overrideProvider(FILE_SYSTEM_DRIVER_KEY).useValue(vol)
            .build();
    });

    afterEach((): void => {
        jest.useRealTimers();
    });

    it("should return null info when CA is missing", (): void => {
        const caService = context.get(CaService);

        expect(caService.getInfo()).toBeNull();
        expect(caService.status()).toContain("Root CA not found");
    });

    it("should read CA certificate info", (): void => {
        vol.fromJSON({
            "certs/ca/Wocker-CA.crt": caCert,
            "certs/ca/Wocker-CA.key": ""
        }, WOCKER_DATA_DIR);

        const info = context.get(CaService).getInfo();

        expect(info).toEqual({
            subject: "C=UA, ST=Kyiv, O=Wocker, CN=Wocker-CA",
            validFrom,
            validTo,
            keyType: "rsa",
            keySize: 2048,
            curve: undefined,
            fingerprint,
            certPath: `${WOCKER_DATA_DIR}/certs/ca/Wocker-CA.crt`,
            hasKey: true
        });
    });

    it("should show days left and missing private key", (): void => {
        jest.useFakeTimers({now: new Date("2036-11-21T19:55:41.000Z")});

        vol.fromJSON({
            "certs/ca/Wocker-CA.crt": caCert
        }, WOCKER_DATA_DIR);

        const status = context.get(CaService).status();

        expect(status).toContain("RSA 2048 (private key missing)");
        expect(status).toContain("Valid (10 days left)");
    });

    it("should show expired status", (): void => {
        jest.useFakeTimers({now: new Date("2037-01-01T00:00:00.000Z")});

        vol.fromJSON({
            "certs/ca/Wocker-CA.crt": caCert,
            "certs/ca/Wocker-CA.key": ""
        }, WOCKER_DATA_DIR);

        expect(context.get(CaService).status()).toContain("Expired");
    });
});
