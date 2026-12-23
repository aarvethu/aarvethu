@flow:COLL-SPONSOR-CAMPAIGN @role:college @ui-verified
Feature: Create a sponsorship campaign
  As a college partner I want to create a sponsored placement so that my college is labelled "Sponsored" and shown first.

  Background:
    Given I am signed in as a college partner and I open the "Sponsorship" tab of the college console

  Scenario: College creates a campaign
    When I fill "Campaign name" (for example "December UG push"), choose a "Placement", and optionally set "State or region" and "Course or discipline"
    And I set the "Budget (credits)"
    And I choose "Continue" and confirm
    Then the campaign is created with its budget and clicks
    And it shows as "Sponsored" wherever students see it

  Scenario: Campaign name or budget is missing
    When I choose "Continue" without a campaign name or budget
    Then the campaign is not created
    And I see what is missing

  Scenario: Not enough sponsorship credits
    Given the budget is higher than my "Sponsorship credits remaining"
    Then the campaign is refused and I see how many credits are left
    And no campaign is created

  Scenario: College sees campaign results
    Then I see "Clicks over the last 14 days" and the "Click ledger"
    And when there are no clicks I see "No clicks yet" with "Clicks on your listing will appear here — organic clicks are free."
    And unpaid sponsored clicks can create Credits invoices under "View invoices"
