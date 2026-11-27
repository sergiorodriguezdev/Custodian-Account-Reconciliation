# Shared Model to Custodian

| Field Name | Schwab Field Name | Fidelity Field Name
| --- | --- | --- |
| account_id | account_id | Acct Number
| account_name | account_title | Primary Owner
| account_type | account_type | Registration
| total_value | total_value | Market Value
| as_of | value_date | As Of
| rep_code | advisor_code | Rep Code
| tax_id_last4 | ssn_last4 | Tax ID

## Gaps/Conflicts
- `total_value` from Schwab is not formatted as currency and `Market Value` from Fidelity is. In the shared model, the formatting from `Market Value` is removed.
- `value_date` from Schwab and `As Of` from Fidelity don't have matching date formats so it is standardized as `yyyy-mm-dd` in the shared model.
- `ssn_last4` from Schwab only contains the last 4 characters of the Tax ID/SSN and `Tax ID` from Fidelity shows the full value. For security reasons, the shared model only stores the last 4 characters of the `Tax ID` from Fidelity.

# Shared Model to Data Sources

| Shared Model Field | Data Source Table | Data Source Field |
| --- | --- | --- |
| account_id | sf_financial_accounts | Account_Number__c |
| rep_code | rep_codes | rep_code |

# Other
- `sf_financial_accounts.Household__c` to `sf_households.Id`