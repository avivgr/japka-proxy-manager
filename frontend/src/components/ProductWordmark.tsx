export const productName = import.meta.env.VITE_PRODUCT_NAME;

export function ProductWordmark({ className }: { className: string }) {
	if (productName === "Nginx Proxy Manager") {
		return <img className={className} src="/images/logo-text-horizontal-grey.png" alt={productName} />;
	}

	return <span className="fw-bold">{productName}</span>;
}
