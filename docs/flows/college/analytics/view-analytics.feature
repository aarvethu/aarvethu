@flow:COLL-ANALYTICS-VIEW @role:college @ui-verified
Feature: View dashboard analytics
  As a college partner I want to see views, applications and earnings so that I can measure my listing.

  Background:
    Given I am signed in as a college partner and I open the "Analytics" tab of the college console

  Scenario: College sees analytics
    Then I see the period selector starting with "Rolling 90 days"
    And I see "Included in every listing" with "Views (30d)", "Distinct profile visits", "Applications" and "Ever shortlisted"
    And I see "Applications funnel"
    And I see "AARVETHU Score — scoring factors" and "Holdings (unpaid earnings)"
    And I see "Your share of paid application fees" and "Weekly cycle"

  Scenario: College changes the period
    When I choose a longer period
    Then the figures in the cards update to that period

  Scenario: There is no activity yet
    Then the cards show zero or "0"
    And the funnel shows no applications without an error
