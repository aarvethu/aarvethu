@flow:STU-GOVCONNECT-VIEW @role:student @ui-verified
Feature: View government schemes and services
  As a student I want verified government links in one place so that I can find scholarships and services that apply to me.

  Background:
    Given I am signed in as a student and I open the "Government Connect" page

  Scenario: Student sees verified government links
    Then I see "Government Connect"
    And I see the list of verified links, each opening the official government website in a new tab
    And while it loads I see "Loading verified links…"

  Scenario: No links are listed yet
    Given no verified links have been added
    Then I see "No verified links"
    And I see "Verified .gov.in links appear here once seeded."

  Scenario: Links cannot be loaded
    Then I see "Links unavailable"
    And if I am signed out I see "Sign in as a student and try again."
