@flow:ADM-PARTNER-VIEW @role:admin @ui-verified
Feature: View landing partners and the hero image
  As a Super Admin I want to see the landing page partners and hero image so that I can manage the landing page.

  Background:
    Given I am signed in as a Super Admin and I open the "Landing Page" tab of the Admin console

  Scenario: Admin sees the landing page assets
    Then I see "Landing Partners" with the partner lists and their logos
    And I see "Landing hero image" with the current hero or a preview

  Scenario: No partners yet
    Given no partners have been added
    Then I see "No partners yet."

  Scenario: Partners cannot load
    Given the partner list fails to load
    Then I see "Unable to load landing partners. Please retry."

  Scenario: Hero cannot load
    Given the hero fails to load
    Then I see "Unable to load the landing hero. Please retry."
