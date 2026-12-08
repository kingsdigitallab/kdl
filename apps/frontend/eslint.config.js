import { config } from "../../eslint.config.js";
import globals from "globals";
export default [
	...config,
	{
		languageOptions: {
			parserOptions: {
				requireConfigFile: false,
			},
			globals: {
				...globals.es2021,
				...globals.node,
				...globals.jest,
				...globals.browser,
			},
		},
	},
];
