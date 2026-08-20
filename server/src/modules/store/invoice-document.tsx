import { Document, Page, StyleSheet, Text, View, type DocumentProps } from '@react-pdf/renderer';
import { palette } from '@dheergayush/tokens';

import { gstComponent, netOf } from './pricing';

/**
 * The GST invoice (task 14).
 *
 * A tax document, so it is laid out for an accountant and an auditor rather than for a
 * shopper: HSN code per line, taxable value and tax shown separately, and a summary
 * grouped by rate — which is how a GSTR return is filed.
 *
 * **The tax is extracted from the price, not added to it.** See `pricing.ts`: an Indian
 * retail price is inclusive of GST by law, so the amount the customer paid is the
 * amount on the invoice and the tax is a component of it. An invoice that added tax on
 * top would show a total the customer never paid.
 *
 * Same black-on-white discipline as the prescription. Invoices get printed, scanned,
 * emailed and photocopied, and none of those preserve colour.
 */

const INK = '#000000';
const MUTED = '#3d3d3d';
const RULE = palette.copper;

const styles = StyleSheet.create({
  page: {
    paddingTop: 40,
    paddingBottom: 56,
    paddingHorizontal: 40,
    fontFamily: 'Inter',
    fontSize: 9,
    color: INK,
    lineHeight: 1.45,
  },

  masthead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  brand: { fontFamily: 'Fraunces', fontSize: 18 },
  title: { fontFamily: 'Fraunces', fontSize: 13, textAlign: 'right' },
  ruleThick: { borderBottomWidth: 2, borderBottomColor: RULE, marginTop: 8, marginBottom: 14 },

  columns: { flexDirection: 'row', justifyContent: 'space-between', gap: 24 },
  column: { flex: 1 },
  label: { fontSize: 7.5, color: MUTED, textTransform: 'uppercase', letterSpacing: 0.8 },
  strong: { fontFamily: 'Inter', fontWeight: 600 },

  tableHead: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: INK,
    paddingBottom: 4,
    marginTop: 18,
  },
  row: {
    flexDirection: 'row',
    borderBottomWidth: 0.5,
    borderBottomColor: '#cccccc',
    paddingVertical: 5,
  },

  // Fixed widths so the columns line up down the page. Percentages would drift as
  // soon as one product name is longer than the others.
  cItem: { width: '34%' },
  cHsn: { width: '12%' },
  cQty: { width: '8%', textAlign: 'right' },
  cRate: { width: '14%', textAlign: 'right' },
  cTaxable: { width: '16%', textAlign: 'right' },
  cGst: { width: '16%', textAlign: 'right' },

  summary: { marginTop: 16, alignSelf: 'flex-end', width: '55%' },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 2 },
  total: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: INK,
    marginTop: 6,
    paddingTop: 6,
  },

  note: { marginTop: 20, fontSize: 8, color: MUTED },

  footer: {
    position: 'absolute',
    bottom: 24,
    left: 40,
    right: 40,
    fontSize: 7,
    color: MUTED,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
});

export interface InvoiceDocumentProps {
  orderNumber: string;
  placedAt: Date;
  seller: { name: string; gstin: string | null; address: string | null };
  buyer: {
    name: string;
    phone: string;
    line1: string;
    line2: string | null;
    city: string;
    state: string;
    pincode: string;
  };
  items: {
    name: string;
    brand: string;
    hsnCode: string;
    quantity: number;
    unitPrice: number;
    gstRate: number;
  }[];
  amounts: {
    subtotal: number;
    deliveryFee: number;
    discount: number;
    gstTotal: number;
    grandTotal: number;
  };
  supportEmail: string;
  supportPhone: string;
}

export function InvoiceDocument(props: InvoiceDocumentProps): React.ReactElement<DocumentProps> {
  const byRate = summariseByRate(props.items);

  return (
    <Document
      title={`Invoice ${props.orderNumber}`}
      author={props.seller.name}
      subject="Tax invoice"
      creator="Dheergayush"
    >
      <Page size="A4" style={styles.page}>
        <View style={styles.masthead}>
          <View>
            <Text style={styles.brand}>Dheergayush</Text>
            <Text style={{ fontSize: 8, color: MUTED }}>{props.seller.name}</Text>
            {props.seller.address ? (
              <Text style={{ fontSize: 8, color: MUTED }}>{props.seller.address}</Text>
            ) : null}
            {/*
              Printed only when it exists. A placeholder GSTIN on a tax document is
              worse than a missing one — the missing one is obvious.
            */}
            {props.seller.gstin ? (
              <Text style={[styles.strong, { fontSize: 9 }]}>GSTIN {props.seller.gstin}</Text>
            ) : null}
          </View>

          <View>
            <Text style={styles.title}>Tax Invoice</Text>
            <Text style={{ fontSize: 9, textAlign: 'right' }}>{props.orderNumber}</Text>
            <Text style={{ fontSize: 8, color: MUTED, textAlign: 'right' }}>
              {formatDate(props.placedAt)}
            </Text>
          </View>
        </View>

        <View style={styles.ruleThick} />

        <View style={styles.columns}>
          <View style={styles.column}>
            <Text style={styles.label}>Billed and delivered to</Text>
            <Text style={styles.strong}>{props.buyer.name}</Text>
            <Text>{props.buyer.line1}</Text>
            {props.buyer.line2 ? <Text>{props.buyer.line2}</Text> : null}
            <Text>
              {props.buyer.city}, {props.buyer.state} {props.buyer.pincode}
            </Text>
            <Text style={{ color: MUTED }}>{props.buyer.phone}</Text>
          </View>

          <View style={styles.column}>
            <Text style={styles.label}>Place of supply</Text>
            <Text>{props.buyer.state}</Text>
          </View>
        </View>

        <View style={styles.tableHead}>
          <Text style={[styles.cItem, styles.label]}>Item</Text>
          <Text style={[styles.cHsn, styles.label]}>HSN</Text>
          <Text style={[styles.cQty, styles.label]}>Qty</Text>
          <Text style={[styles.cRate, styles.label]}>Rate</Text>
          <Text style={[styles.cTaxable, styles.label]}>Taxable</Text>
          <Text style={[styles.cGst, styles.label]}>GST</Text>
        </View>

        {props.items.map((item, index) => {
          const lineTotal = item.unitPrice * item.quantity;

          return (
            <View key={index} style={styles.row} wrap={false}>
              <View style={styles.cItem}>
                <Text>{item.name}</Text>
                <Text style={{ fontSize: 7.5, color: MUTED }}>{item.brand}</Text>
              </View>
              <Text style={styles.cHsn}>{item.hsnCode}</Text>
              <Text style={styles.cQty}>{item.quantity}</Text>
              <Text style={styles.cRate}>{rupees(item.unitPrice)}</Text>
              <Text style={styles.cTaxable}>{rupees(netOf(lineTotal, item.gstRate))}</Text>
              <Text style={styles.cGst}>
                {rupees(gstComponent(lineTotal, item.gstRate))} ({item.gstRate}%)
              </Text>
            </View>
          );
        })}

        <View style={styles.summary}>
          <View style={styles.summaryRow}>
            <Text style={{ color: MUTED }}>Subtotal (inclusive of GST)</Text>
            <Text>{rupees(props.amounts.subtotal)}</Text>
          </View>

          {props.amounts.deliveryFee > 0 ? (
            <View style={styles.summaryRow}>
              <Text style={{ color: MUTED }}>Delivery</Text>
              <Text>{rupees(props.amounts.deliveryFee)}</Text>
            </View>
          ) : null}

          {props.amounts.discount > 0 ? (
            <View style={styles.summaryRow}>
              <Text style={{ color: MUTED }}>Discount</Text>
              <Text>−{rupees(props.amounts.discount)}</Text>
            </View>
          ) : null}

          {/* Grouped by rate, which is the shape a GSTR return wants. */}
          {byRate.map((group) => (
            <View key={group.rate} style={styles.summaryRow}>
              <Text style={{ color: MUTED }}>
                GST @ {group.rate}% on {rupees(group.taxable)}
              </Text>
              <Text>{rupees(group.tax)}</Text>
            </View>
          ))}

          <View style={styles.total}>
            <Text style={styles.strong}>Total paid</Text>
            <Text style={styles.strong}>{rupees(props.amounts.grandTotal)}</Text>
          </View>
        </View>

        <Text style={styles.note}>
          Prices are inclusive of GST. The tax shown above is the component contained in
          the amount paid, not an additional charge. Questions about this invoice:{' '}
          {props.supportEmail} · {props.supportPhone}
        </Text>

        <View style={styles.footer} fixed>
          <Text>Invoice {props.orderNumber}</Text>
          <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
        </View>
      </Page>
    </Document>
  );
}

/** Taxable value and tax per rate — the summary a return is filed from. */
function summariseByRate(
  items: InvoiceDocumentProps['items'],
): { rate: number; taxable: number; tax: number }[] {
  const groups = new Map<number, { rate: number; taxable: number; tax: number }>();

  for (const item of items) {
    const lineTotal = item.unitPrice * item.quantity;
    const group = groups.get(item.gstRate) ?? { rate: item.gstRate, taxable: 0, tax: 0 };

    group.taxable += netOf(lineTotal, item.gstRate);
    group.tax += gstComponent(lineTotal, item.gstRate);
    groups.set(item.gstRate, group);
  }

  return [...groups.values()].sort((a, b) => a.rate - b.rate);
}

/** Paise → `₹1,234.50`. Two decimals always: an invoice does not round to the rupee. */
function rupees(paise: number): string {
  return `₹${(paise / 100).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatDate(date: Date): string {
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  }).format(date);
}
