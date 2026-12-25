@flow:SUP-SLA-REVIEW @role:support @missing-ui
Feature: Review a breach
  Background:
    Given I am signed in with the authorised support role and open SLA queue

  Scenario: Eligible action
    When I verify original deadline, meaningful response, pauses and evidence
    Then a reasoned finding reaches Super Admin

  Scenario: Refusal or retry
    When I try to issue unapproved compensation
    Then no student credit or refund is created

  Scenario: Wrong account or role
    When I sign out or use an unauthorised account
    Then the system refuses the action without exposing records or changing their state
