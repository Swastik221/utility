package app.stoic.planner;

import android.content.Context;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.AtomicFile;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;
import java.security.KeyStore;
import java.security.SecureRandom;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;

/** Every file Stoic keeps. The journal is encrypted with a key that only this phone's secure hardware can open. */
final class Vault {
    static final Object LOCK = new Object();
    private static final String ALIAS = "stoic-vault";
    private static final int KEEP = 7;

    static File dir(Context c) { File d = new File(c.getFilesDir(), "stoic"); d.mkdirs(); return d; }
    static File dir(Context c, String kind) { File d = new File(dir(c), kind); d.mkdirs(); return d; }

    /** Written beside the real file, flushed, then swapped in, so a dead battery never leaves half a file. */
    static void write(File f, byte[] data) throws IOException {
        synchronized (LOCK) {
            AtomicFile a = new AtomicFile(f);
            FileOutputStream out = a.startWrite();
            try { out.write(data); a.finishWrite(out); } catch (IOException e) { a.failWrite(out); throw e; }
        }
    }
    static byte[] read(File f) throws IOException { synchronized (LOCK) { return new AtomicFile(f).readFully(); } }
    static String text(File f) { try { return new String(read(f), StandardCharsets.UTF_8); } catch (IOException e) { return null; } }

    private static SecretKey wrapper() throws Exception {
        KeyStore s = KeyStore.getInstance("AndroidKeyStore");
        s.load(null);
        if (s.getKey(ALIAS, null) instanceof SecretKey k) return k;
        KeyGenerator g = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        g.init(new KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).setKeySize(256).build());
        return g.generateKey();
    }
    private static byte[] seal(SecretKey k, byte[] data) throws Exception {
        Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
        c.init(Cipher.ENCRYPT_MODE, k);
        byte[] iv = c.getIV(), body = c.doFinal(data), out = new byte[1 + iv.length + body.length];
        out[0] = (byte) iv.length;
        System.arraycopy(iv, 0, out, 1, iv.length);
        System.arraycopy(body, 0, out, 1 + iv.length, body.length);
        return out;
    }
    private static byte[] open(SecretKey k, byte[] blob) throws Exception {
        int n = blob[0];
        Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
        c.init(Cipher.DECRYPT_MODE, k, new GCMParameterSpec(128, blob, 1, n));
        return c.doFinal(blob, 1 + n, blob.length - 1 - n);
    }
    /** One key encrypts the files, and the phone's hardware keeps that key wrapped. */
    private static SecretKey key(Context c, boolean make) throws Exception {
        File f = new File(dir(c), "vault.key");
        if (f.exists()) return new SecretKeySpec(open(wrapper(), read(f)), "AES");
        if (!make) return null;
        byte[] raw = new byte[32];
        new SecureRandom().nextBytes(raw);
        write(f, seal(wrapper(), raw));
        return new SecretKeySpec(raw, "AES");
    }

    /** Makes the key before it is first needed, because the phone can take a few seconds over it. */
    static void ready(Context c) { synchronized (LOCK) { try { if (!new File(dir(c), "vault.key").exists()) key(c, true); } catch (Exception e) { android.util.Log.w("Stoic", "key", e); } } }

    private static List<File> backups(Context c, String name) {
        File[] all = dir(c, "backups").listFiles((d, n) -> n.startsWith(name + "."));
        List<File> l = new ArrayList<>(all == null ? List.of() : Arrays.asList(all));
        l.sort((a, b) -> b.getName().compareTo(a.getName()));
        return l;
    }
    static void save(Context c, String name, String data) throws Exception {
        synchronized (LOCK) {
            File f = new File(dir(c), name), copy = new File(dir(c, "backups"), name + "." + LocalDate.now());
            // Keeps the first version of each day, for a week
            if (f.exists() && !copy.exists()) {
                Files.copy(f.toPath(), copy.toPath(), StandardCopyOption.REPLACE_EXISTING);
                List<File> old = backups(c, name);
                for (int i = KEEP; i < old.size(); i++) old.get(i).delete();
            }
            byte[] b = data.getBytes(StandardCharsets.UTF_8);
            write(f, name.equals("vault") ? seal(key(c, true), b) : b);
        }
    }
    static List<String> load(Context c, String name) {
        List<String> out = new ArrayList<>();
        synchronized (LOCK) {
            List<File> tries = new ArrayList<>();
            File f = new File(dir(c), name);
            if (f.exists()) tries.add(f);
            tries.addAll(backups(c, name));
            boolean first = true;
            for (File t : tries) {
                try {
                    byte[] b = read(t);
                    out.add(new String(name.equals("vault") ? open(key(c, false), b) : b, StandardCharsets.UTF_8));
                } catch (Exception e) {
                    // Kept aside rather than overwritten, and the app is told there was something it could not read
                    if (first && t == f) { f.renameTo(new File(dir(c), name + ".unreadable-" + System.currentTimeMillis())); out.add(""); }
                }
                first = false;
            }
        }
        return out;
    }
    static void erase(File f) { File[] l = f.listFiles(); if (l != null) for (File x : l) erase(x); f.delete(); }
}
