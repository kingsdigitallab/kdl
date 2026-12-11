export const data = {
	layout: "layouts/base.njk",
};

export const render = function ({ content, collections }) {
	return `
<article>
${content}
<div class="contact-us-cards">
${collections.contact_us
	.sort((a, b) => a.data.order - b.data.order)
	.map(({ data, content }) => {
		const { title, feature } = data;
		return `
<div class="contact-us-card">
<h3>${title}</h3>
<p>${content}</p>
<div class="feature">
<a href="${feature.href}" target="_blank">${feature.title}</a>
</div>
</div>
`;
	})
	.join("\n")}
</div>
</article>
`;
};
