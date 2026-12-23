@flow:GUIDE-OFFERS-WITHDRAW @role:guide @ui-verified
Feature: Withdraw an offer
  As a guide I want to withdraw an offer so that it no longer applies to students.

  Background:
    Given I am signed in as a guide and I open the "Offers" tab of the guide console

  Scenario: Guide withdraws an offer
    When I choose "Withdraw" on an offer
    Then I see "Offer withdrawn."
    And the offer shows the status badge "Withdrawn"

  Scenario: Offer is already approved
    Given an offer is already approved
    Then "Withdraw" is not available for it
    And the approved concession stays on the college profile

  Scenario: Withdrawing fails
    Given the offer cannot be withdrawn
    Then I see the reason in a message
    And the offer keeps its previous status
