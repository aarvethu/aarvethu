@flow:GUIDE-OFFERS-VIEW @role:guide @ui-verified
Feature: View offers
  As a guide I want to see the fee concessions I sent and their status so that I can follow them up.

  Background:
    Given I am signed in as a guide and I open the "Offers" tab of the guide console

  Scenario: Guide sees offers with statuses
    Then I see "My offers"
    And each offer shows its status badge "Approved", "Rejected", "Withdrawn" or "Pending college approval"
    And each offer shows the college, course and fee concession

  Scenario: No offers yet
    Given I have not sent any offer
    Then I see "No offers yet"
    And I see "Approved concessions appear on college profiles."

  Scenario: Guide opens a college offer page
    When I choose "Select a college" and pick a college
    Then its courses are listed
    And I see the note "Applies to the 2027 intake, first-year fee only."
