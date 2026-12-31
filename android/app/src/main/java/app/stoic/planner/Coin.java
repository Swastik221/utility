package app.stoic.planner;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Matrix;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.view.View;
import androidx.core.graphics.PathParser;

/** One round action beside the mascot. Stepped like a pixel coin in LARPERS, a soft key in NERDS. */
final class Coin extends View {
    private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Path icon, shape = new Path(), scaled = new Path();
    private final boolean pixel, hot;
    private final int ink, fill, line, accent, onHot;

    Coin(Context c, String d, String label, boolean pixel, boolean hot, int ink, int fill, int line, int accent, int onHot) {
        super(c);
        Path q;
        try { q = PathParser.createPathFromPathData(d); } catch (RuntimeException e) { q = new Path(); }
        icon = q; this.pixel = pixel; this.hot = hot; this.ink = ink; this.fill = fill; this.line = line; this.accent = accent; this.onHot = onHot;
        setContentDescription(label); setClickable(true); setFocusable(true);
    }
    @Override protected void onSizeChanged(int w, int h, int ow, int oh) {
        shape.reset();
        float m = w * 0.04f, s = (w - 2 * m) / 14f;
        if (pixel) {
            // An octagon with stairs for corners
            int[][] steps = { { 4, 0 }, { 10, 0 }, { 10, 1 }, { 12, 1 }, { 12, 2 }, { 13, 2 }, { 13, 4 }, { 14, 4 }, { 14, 10 }, { 13, 10 }, { 13, 12 }, { 12, 12 }, { 12, 13 }, { 10, 13 }, { 10, 14 }, { 4, 14 }, { 4, 13 }, { 2, 13 }, { 2, 12 }, { 1, 12 }, { 1, 10 }, { 0, 10 }, { 0, 4 }, { 1, 4 }, { 1, 2 }, { 2, 2 }, { 2, 1 }, { 4, 1 } };
            for (int i = 0; i < steps.length; i++) { float x = m + steps[i][0] * s, y = m + steps[i][1] * s; if (i == 0) shape.moveTo(x, y); else shape.lineTo(x, y); }
            shape.close();
        } else shape.addOval(new RectF(m, m, w - m, h - m), Path.Direction.CW);
        float k = w * 0.44f / 24f;
        Matrix t = new Matrix();
        t.setScale(k, k); t.postTranslate(w / 2f - 12 * k, h / 2f - 12 * k);
        icon.transform(t, scaled);
    }
    @Override protected void onDraw(Canvas g) {
        float w = getWidth();
        boolean down = isPressed();
        p.setStyle(Paint.Style.FILL);
        if (!pixel) { p.setColor(hot ? 0xff171b34 : line); g.save(); g.translate(0, w * 0.045f); g.drawPath(shape, p); g.restore(); }
        p.setColor(hot ? accent : fill);
        if (down) { g.save(); g.translate(0, w * 0.03f); }
        g.drawPath(shape, p);
        p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(w * (pixel ? 0.035f : 0.026f)); p.setColor(hot ? (pixel ? Color.parseColor("#ff9a80") : accent) : line);
        g.drawPath(shape, p);
        p.setStrokeWidth(w * 0.036f); p.setStrokeCap(Paint.Cap.ROUND); p.setStrokeJoin(Paint.Join.ROUND); p.setColor(hot ? onHot : ink);
        g.drawPath(scaled, p);
        if (down) g.restore();
    }
    @Override protected void drawableStateChanged() { super.drawableStateChanged(); invalidate(); }
}
