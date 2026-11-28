export const productName = import.meta.env.VITE_PRODUCT_NAME;

export function ProductWordmark() {
	return (
		<span className="d-inline-flex align-items-center gap-2 fw-bold">
			<img src="/images/japka-icon.png" width={36} height={36} className="rounded-2 flex-shrink-0" alt="" />
			{productName}
		</span>
	);
}
