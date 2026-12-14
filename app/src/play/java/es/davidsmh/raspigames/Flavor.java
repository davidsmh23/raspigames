package es.davidsmh.raspigames;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.os.Handler;
import android.os.Looper;
import android.widget.Toast;

import com.android.billingclient.api.BillingClient;
import com.android.billingclient.api.BillingClientStateListener;
import com.android.billingclient.api.BillingFlowParams;
import com.android.billingclient.api.BillingResult;
import com.android.billingclient.api.ConsumeParams;
import com.android.billingclient.api.PendingPurchasesParams;
import com.android.billingclient.api.ProductDetails;
import com.android.billingclient.api.Purchase;
import com.android.billingclient.api.QueryProductDetailsParams;
import com.android.billingclient.api.QueryPurchasesParams;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Variante «play» (Google Play): Play actualiza la app (no se permite hacerlo por libre, así que no hay actualizador ni permiso de instalar paquetes) y es la única
 * con propinas, cobradas con Google Play Billing, como RaspiMusic y RaspiMovie. Propinas (tip_small, tip_medium, tip_large, tip_099, tip_299, tip_1999, tip_4999):
 * productos de un solo uso que se consumen para poder repetirlas. La app no tiene ninguna función de pago.
 */
final class Flavor {
    private Flavor() { }
    static final boolean HAS_UPDATER = true;   // «Buscar actualizaciones» = consulta a Google Play (In-App Updates, PlayUpdate)
    static final boolean CAN_TIP = true;

    private static final String[] TIPS = { "tip_small", "tip_medium", "tip_large", "tip_099", "tip_299", "tip_1999", "tip_4999" };
    private static final Handler MAIN = new Handler(Looper.getMainLooper());
    private static BillingClient billing;
    private static final Map<String, ProductDetails> products = new HashMap<>();
    private static RaspiActivity act;
    private static boolean thanks;

    private static String t(String es, String en) { return "es".equals(Locale.getDefault().getLanguage()) ? es : en; }

    static void onCreate(RaspiActivity a) { act = a; setupBilling(a); }
    static void onResume(Activity a) { if (billing != null && billing.isReady()) refreshPurchases(); PlayUpdate.check(a); }   // Play: ¿versión nueva? (In-App Updates)
    static void onDestroy(RaspiActivity a) { if (act == a) act = null; }
    static void onStart(Activity a) { }
    static void checkUpdate(Activity a, boolean manual) { PlayUpdate.check(a, manual); }
    static boolean handleLogin(Activity a, Intent i) { return false; }

    private static void setupBilling(Context c) {
        if (billing != null) return;
        billing = BillingClient.newBuilder(c.getApplicationContext())
                .setListener((res, purchases) -> { if (res.getResponseCode() == BillingClient.BillingResponseCode.OK && purchases != null) for (Purchase p : purchases) handle(p); })
                .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build())
                .build();
        connect();
    }

    private static void connect() {
        billing.startConnection(new BillingClientStateListener() {
            @Override public void onBillingSetupFinished(BillingResult r) {
                if (r.getResponseCode() != BillingClient.BillingResponseCode.OK) return;
                queryProducts();
                refreshPurchases();
            }
            @Override public void onBillingServiceDisconnected() { MAIN.postDelayed(Flavor::connect, 5000); }
        });
    }

    private static void queryProducts() {
        List<QueryProductDetailsParams.Product> list = new ArrayList<>();
        for (String id : TIPS) list.add(QueryProductDetailsParams.Product.newBuilder().setProductId(id).setProductType(BillingClient.ProductType.INAPP).build());
        billing.queryProductDetailsAsync(QueryProductDetailsParams.newBuilder().setProductList(list).build(), (res, result) -> {
            if (res.getResponseCode() != BillingClient.BillingResponseCode.OK || result == null) return;
            for (ProductDetails d : result.getProductDetailsList()) products.put(d.getProductId(), d);
            pushStore();
        });
    }

    /** Propinas pendientes (por ejemplo, si la app se cerró antes de consumirlas): se consumen para poder repetirlas. */
    private static void refreshPurchases() {
        billing.queryPurchasesAsync(QueryPurchasesParams.newBuilder().setProductType(BillingClient.ProductType.INAPP).build(), (res, list) -> {
            if (res.getResponseCode() == BillingClient.BillingResponseCode.OK) for (Purchase p : list) handle(p);
        });
    }

    private static void handle(Purchase p) {
        if (p.getPurchaseState() != Purchase.PurchaseState.PURCHASED) return;
        boolean tip = false;
        for (String id : p.getProducts()) if (id.startsWith("tip_")) tip = true;
        if (!tip) return;
        billing.consumeAsync(ConsumeParams.newBuilder().setPurchaseToken(p.getPurchaseToken()).build(), (r, tok) -> {
            if (r.getResponseCode() == BillingClient.BillingResponseCode.OK) { thanks = true; pushStore(); }
        });
    }

    static void buy(Activity a, String id) {
        ProductDetails d = products.get(id);
        if (billing == null || !billing.isReady() || d == null) {
            MAIN.post(() -> Toast.makeText(a, t("La tienda de Google Play no está disponible ahora mismo", "The Google Play store isn't available right now"), Toast.LENGTH_LONG).show());
            return;
        }
        BillingFlowParams.ProductDetailsParams pd = BillingFlowParams.ProductDetailsParams.newBuilder().setProductDetails(d).build();
        MAIN.post(() -> billing.launchBillingFlow(a, BillingFlowParams.newBuilder().setProductDetailsParamsList(Collections.singletonList(pd)).build()));
    }

    /** Estado de la tienda para la web: precios y si hay que dar las gracias (propina recibida). */
    static String storeState() {
        try {
            JSONObject o = new JSONObject();
            o.put("ready", billing != null && billing.isReady());
            o.put("thanks", thanks);
            thanks = false;
            JSONArray arr = new JSONArray();
            for (ProductDetails d : products.values()) {
                ProductDetails.OneTimePurchaseOfferDetails off = d.getOneTimePurchaseOfferDetails();
                arr.put(new JSONObject().put("id", d.getProductId()).put("price", off == null ? "" : off.getFormattedPrice()));
            }
            o.put("products", arr);
            return o.toString();
        } catch (Exception e) { return "{}"; }
    }

    private static void pushStore() { if (act != null) act.pushEvent("store", storeState()); }
}
