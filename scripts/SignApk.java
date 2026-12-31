import com.android.apksig.ApkSigner;
import com.android.apksig.ApkVerifier;
import java.io.File;
import java.io.FileInputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.KeyStore;
import java.security.PrivateKey;
import java.security.cert.X509Certificate;
import java.util.List;

/** Signs an Android app with the real key and checks the result. Arguments: folder with the key, app to sign, where to write it. */
class SignApk {
    public static void main(String[] a) throws Exception {
        Path dir = Path.of(a[0]);
        char[] pass = Files.readString(dir.resolve("password.txt")).trim().toCharArray();
        KeyStore s = KeyStore.getInstance("PKCS12");
        try (FileInputStream in = new FileInputStream(dir.resolve("stoic-android.p12").toFile())) { s.load(in, pass); }
        X509Certificate cert = (X509Certificate) s.getCertificate("stoic");
        ApkSigner.SignerConfig who = new ApkSigner.SignerConfig.Builder("stoic", (PrivateKey) s.getKey("stoic", pass), List.of(cert)).build();
        new ApkSigner.Builder(List.of(who)).setInputApk(new File(a[1])).setOutputApk(new File(a[2])).setMinSdkVersion(26).setV1SigningEnabled(false).setV2SigningEnabled(true).setV3SigningEnabled(true).setOtherSignersSignaturesPreserved(false).build().sign();
        ApkVerifier.Result r = new ApkVerifier.Builder(new File(a[2])).setMinCheckedPlatformVersion(26).build().verify();
        if (!r.isVerified() || r.getSignerCertificates().size() != 1 || !r.getSignerCertificates().get(0).equals(cert)) throw new IllegalStateException("The signature does not check out: " + r.getErrors());
        System.out.println("Signed and verified (v2 " + r.isVerifiedUsingV2Scheme() + ", v3 " + r.isVerifiedUsingV3Scheme() + ")");
    }
}
